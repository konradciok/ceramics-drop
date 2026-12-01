import { afterEach, describe, it, expect, vi } from 'vitest';

// The free-shipping threshold seam (src/lib/free-shipping.ts); unset unless a test sets it.
const freeShipping = vi.hoisted(() => ({ threshold: {} as Partial<Record<'pln' | 'eur' | 'gbp', number>> }));
vi.mock('./free-shipping', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./free-shipping')>();
  return { ...actual, freeShippingThreshold: (c: 'pln' | 'eur' | 'gbp') => freeShipping.threshold[c] ?? null };
});

import {
  attemptIdentityKey,
  cartShippingEstimate,
  parsePromoRule,
  cartSummaryAmounts,
  checkoutPreBodyError,
  parseCheckoutAmounts,
  resolveConfirmedAmounts,
  shouldKeepAttemptIdOnCatch,
  CHECKOUT_KEEP_ATTEMPT_STATUSES,
  OPT_IN_FREEZE_TTL_MS,
  readSentMarketingOptIn,
  rememberSentMarketingOptIn,
} from './checkout-client';

describe('cart summary vs. what Stripe will charge', () => {
  // The cart prices shipping from the CODE-default tables; /api/checkout prices
  // the PaymentIntent from the CMS-published bundle. A publish between page
  // load and payment moves one and not the other, so once the PaymentIntent
  // exists the server's figures have to win — otherwise the buyer reads one
  // total and is charged another, with nothing in the UI showing the real one.

  /** What the cart computed for itself: 90 zł of goods + the constant 30 zł kurier. */
  const ESTIMATE = { currency: 'pln', subtotal: 90, shipping: 30, discount: 0, total: 120 } as const;
  /** What checkout actually charged: the published 44 zł kurier rate. */
  const CONFIRMED = { currency: 'pln', subtotal: 9_000, shipping: 4_400, discount: 0, total: 13_400 } as const;

  it('shows the live estimate while there is nothing authoritative yet', () => {
    // Pre-PaymentIntent the estimate is a legitimate quote and must keep
    // tracking the buyer's delivery/promo/currency choices.
    expect(cartSummaryAmounts(ESTIMATE, null)).toEqual({ ...ESTIMATE, confirmed: false });
  });

  it('the SERVER figures win once the PaymentIntent exists — not the client-computed ones', () => {
    const summary = cartSummaryAmounts(ESTIMATE, CONFIRMED);
    expect(summary.shipping).toBe(44);
    expect(summary.total).toBe(134);
    // The values the cart would otherwise have gone on displaying.
    expect(summary.shipping).not.toBe(ESTIMATE.shipping);
    expect(summary.total).not.toBe(ESTIMATE.total);
    expect(summary.confirmed).toBe(true);
  });

  it('swaps the whole snapshot, so the displayed rows still reconcile', () => {
    // Swapping only shipping/total would leave a subtotal that no longer adds
    // up to the total printed under it.
    const summary = cartSummaryAmounts(
      { currency: 'pln', subtotal: 90, shipping: 30, discount: 10, total: 110 },
      { currency: 'pln', subtotal: 9_500, shipping: 4_400, discount: 1_000, total: 12_900 },
    );
    expect(summary.subtotal - summary.discount + summary.shipping).toBe(summary.total);
    expect(summary).toEqual({ currency: 'pln', subtotal: 95, shipping: 44, discount: 10, total: 129, confirmed: true });
  });

  it('carries the charged currency, so a mid-payment currency switch cannot relabel the amount', () => {
    // The header switcher stays live behind the mounted Stripe form.
    const summary = cartSummaryAmounts({ ...ESTIMATE, currency: 'gbp' }, CONFIRMED);
    expect(summary.currency).toBe('pln');
    expect(summary.total).toBe(134);
  });

  it('gives the gift-card panel the charged currency once confirmed, the live one before', () => {
    // GiftCardPayment formats the server-confirmed cash remainder — the amount
    // Stripe actually takes — so once that exists it must be labelled in the
    // charged currency, not whatever the switcher now says. Before
    // confirmation nothing is charged yet and the live currency is correct (it
    // is also what `giftCard.currency` is matched against on apply).
    // CartView derives exactly this pair: `confirmed ? currency : printCurrency`.
    const afterSwitch = cartSummaryAmounts({ ...ESTIMATE, currency: 'gbp' }, CONFIRMED);
    expect(afterSwitch.confirmed).toBe(true);
    expect(afterSwitch.currency).toBe('pln');

    const beforePayment = cartSummaryAmounts({ ...ESTIMATE, currency: 'gbp' }, null);
    expect(beforePayment.confirmed).toBe(false);
    expect(beforePayment.currency).toBe('gbp');
  });
});

describe('parseCheckoutAmounts', () => {
  const VALID = { currency: 'eur', subtotal: 4_200, shipping: 1_500, discount: 100, total: 5_600 };

  it('accepts a well-formed payload', () => {
    expect(parseCheckoutAmounts(VALID)).toEqual(VALID);
  });

  it('falls back to null rather than render a garbled or partial price', () => {
    // Each of these must leave the cart on its own estimate — no worse than
    // before the field existed, and never a blank/NaN price on a payment page.
    expect(parseCheckoutAmounts(undefined)).toBeNull();        // older deployment
    expect(parseCheckoutAmounts(null)).toBeNull();
    expect(parseCheckoutAmounts('13400')).toBeNull();
    expect(parseCheckoutAmounts({ ...VALID, total: undefined })).toBeNull();
    expect(parseCheckoutAmounts({ ...VALID, total: '5600' })).toBeNull();
    expect(parseCheckoutAmounts({ ...VALID, total: 56.5 })).toBeNull();   // minor units are integers
    expect(parseCheckoutAmounts({ ...VALID, shipping: -1 })).toBeNull();
    expect(parseCheckoutAmounts({ ...VALID, total: Number.NaN })).toBeNull();
    expect(parseCheckoutAmounts({ ...VALID, currency: 'usd' })).toBeNull(); // not a sellable currency
    expect(parseCheckoutAmounts({ ...VALID, currency: undefined })).toBeNull();
  });

  it('accepts a zero-shipping, zero-discount order (pickup, gift card)', () => {
    const free = { currency: 'pln', subtotal: 9_000, shipping: 0, discount: 0, total: 9_000 };
    expect(parseCheckoutAmounts(free)).toEqual(free);
  });

  it('rejects a payload whose total does not reconcile with subtotal - discount + shipping', () => {
    // Every field is individually valid, but they don't add up — a snapshot
    // like this would render contradictory order rows on the cart summary.
    expect(parseCheckoutAmounts({ ...VALID, total: VALID.total + 1 })).toBeNull();
    expect(parseCheckoutAmounts({ ...VALID, total: VALID.total - 1 })).toBeNull();
  });

  it('rejects a discount greater than the subtotal', () => {
    expect(
      parseCheckoutAmounts({ currency: 'eur', subtotal: 1_000, shipping: 500, discount: 1_500, total: 0 }),
    ).toBeNull();
  });
});

describe('resolveConfirmedAmounts (Finding 1: absent vs. malformed amounts)', () => {
  const VALID = { currency: 'eur', subtotal: 4_200, shipping: 1_500, discount: 100, total: 5_600 };

  it('treats an entirely absent `amounts` field as the legitimate older-deployment case', () => {
    // No `amounts` key at all — the caller should keep its own live estimate,
    // not reject the response. `response.amounts` is `undefined` here exactly
    // as it would be after `JSON.parse` on a body that never included the key.
    expect(resolveConfirmedAmounts(undefined)).toEqual({ ok: true, amounts: null });
  });

  it('parses a well-formed `amounts` field through to the caller', () => {
    expect(resolveConfirmedAmounts(VALID)).toEqual({ ok: true, amounts: VALID });
  });

  it('rejects the whole response when `amounts` is PRESENT but malformed — never falls back to the estimate', () => {
    // This is the bug Finding 1 closes: a present-but-garbled payload used to
    // come back as `{ amounts: null }`, which a caller could (and did)
    // mistake for "nothing confirmed yet, show the live estimate" — the exact
    // same shape as the legitimate absent-field case above. `ok: false` here
    // is what lets the caller tell the two apart and reject instead.
    expect(resolveConfirmedAmounts(null)).toEqual({ ok: false });
    expect(resolveConfirmedAmounts('5600')).toEqual({ ok: false });
    expect(resolveConfirmedAmounts({ ...VALID, total: undefined })).toEqual({ ok: false });
    expect(resolveConfirmedAmounts({ ...VALID, currency: 'usd' })).toEqual({ ok: false });
  });

  it('rejects an arithmetically incoherent `amounts` field the same way (Finding 2 composes with Finding 1)', () => {
    // A reconciliation failure is a malformed payload, so it must route
    // through the same reject path as any other malformed `amounts` — not
    // bypass it and fall back to the estimate.
    expect(resolveConfirmedAmounts({ ...VALID, total: VALID.total + 1 })).toEqual({ ok: false });
    expect(resolveConfirmedAmounts({ ...VALID, discount: VALID.subtotal + 1 })).toEqual({ ok: false });
  });
});

describe('attemptIdentityKey (promo hard gate)', () => {
  // The Stripe idempotency key `pi_create_<orderId>` is amount-sensitive and
  // claim_promo_redemption rejects a reused order id carrying a DIFFERENT
  // promo — so applying, removing, or changing a code MUST change the attempt
  // identity (which regenerates attemptId), exactly like a cart change does.
  it('changes when a promo is applied, removed, or swapped', () => {
    const bare = attemptIdentityKey('k01|k02', null);
    const withPromo = attemptIdentityKey('k01|k02', 'WELCOME10');
    const withOther = attemptIdentityKey('k01|k02', 'ART10');
    expect(withPromo).not.toBe(bare);
    expect(withOther).not.toBe(withPromo);
  });

  it('is stable for the same cart + same code', () => {
    expect(attemptIdentityKey('k01', 'WELCOME10')).toBe(attemptIdentityKey('k01', 'WELCOME10'));
    expect(attemptIdentityKey('k01', null)).toBe(attemptIdentityKey('k01', null));
  });

  it('still changes when the cart changes', () => {
    expect(attemptIdentityKey('k01', 'WELCOME10')).not.toBe(attemptIdentityKey('k02', 'WELCOME10'));
  });

  it('a promo code cannot collide with a cart-only identity (delimiter is unambiguous)', () => {
    // A cart key never contains the reserved delimiter, so no (cartKey, promo)
    // pair can alias a different pair's identity.
    expect(attemptIdentityKey('k01', 'X')).not.toBe(attemptIdentityKey('k01|promo:X', null));
  });
});

describe('checkoutPreBodyError', () => {
  it('maps a bare 503 (no body) to a keep-attemptId recovery path', () => {
    expect(checkoutPreBodyError(503)).toEqual({
      errorKey: 'cart.serviceUnavailable',
      analyticsReason: 'service_unavailable',
      analyticsStatus: 503,
    });
  });

  it('returns null for a coded 503 (handled downstream), including retired print codes', () => {
    expect(checkoutPreBodyError(503, { error: 'other' })).toBeNull();
    expect(checkoutPreBodyError(503, { error: 'print_asset_error' })).toBeNull();
  });

  it('maps 429 to rate-limited recovery', () => {
    expect(checkoutPreBodyError(429)).toEqual({
      errorKey: 'cart.rateLimited',
      analyticsReason: 'rate_limited',
      analyticsStatus: 429,
    });
  });

  it('returns null for unhandled statuses', () => {
    expect(checkoutPreBodyError(500)).toBeNull();
  });
});

describe('shouldKeepAttemptIdOnCatch', () => {
  it('keeps attemptId for pre-PI failure statuses', () => {
    for (const status of CHECKOUT_KEEP_ATTEMPT_STATUSES) {
      expect(shouldKeepAttemptIdOnCatch(status)).toBe(true);
    }
  });

  it('discards attemptId for generic failures', () => {
    expect(shouldKeepAttemptIdOnCatch(500)).toBe(false);
  });

  it('keeps attemptId when a 503 body parse throws after the response arrived', () => {
    expect(shouldKeepAttemptIdOnCatch(503)).toBe(true);
  });
});

describe('marketing opt-in frozen per checkout attempt', () => {
  const memory = () => {
    const map = new Map<string, string>();
    return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
  };

  it('returns null before anything was sent for the attempt', () => {
    expect(readSentMarketingOptIn('k', 'a1', memory())).toBeNull();
  });

  it('returns the value sent with the same attemptId', () => {
    const storage = memory();
    rememberSentMarketingOptIn('k', 'a1', true, storage);
    expect(readSentMarketingOptIn('k', 'a1', storage)).toBe(true);
    rememberSentMarketingOptIn('k', 'a1', false, storage);
    expect(readSentMarketingOptIn('k', 'a1', storage)).toBe(false);
  });

  it('unlocks once the attemptId changes', () => {
    const storage = memory();
    rememberSentMarketingOptIn('k', 'a1', true, storage);
    expect(readSentMarketingOptIn('k', 'a2', storage)).toBeNull();
  });

  it('keeps each attempt frozen when another attempt is recorded (two tabs)', () => {
    const storage = memory();
    rememberSentMarketingOptIn('k', 'a1', true, storage);
    rememberSentMarketingOptIn('k', 'a2', false, storage);
    expect(readSentMarketingOptIn('k', 'a1', storage)).toBe(true);
    expect(readSentMarketingOptIn('k', 'a2', storage)).toBe(false);
  });

  it('never evicts a live attempt, however many newer ones are recorded', () => {
    const storage = memory();
    rememberSentMarketingOptIn('k', 'live', true, storage, 0);
    for (let i = 0; i < 100; i++) rememberSentMarketingOptIn('k', `a${i}`, false, storage, 1000 + i);
    expect(readSentMarketingOptIn('k', 'live', storage, 2000)).toBe(true);
  });

  it('expires a choice once its attempt can no longer be replayed', () => {
    const storage = memory();
    rememberSentMarketingOptIn('k', 'a1', true, storage, 0);
    expect(readSentMarketingOptIn('k', 'a1', storage, OPT_IN_FREEZE_TTL_MS - 1)).toBe(true);
    expect(readSentMarketingOptIn('k', 'a1', storage, OPT_IN_FREEZE_TTL_MS)).toBeNull();
    rememberSentMarketingOptIn('k', 'a2', false, storage, OPT_IN_FREEZE_TTL_MS);
    expect(JSON.parse(storage.getItem('k') ?? '{}')).not.toHaveProperty('a1');
  });

  it('does not extend an attempt by re-sending it', () => {
    const storage = memory();
    rememberSentMarketingOptIn('k', 'a1', true, storage, 0);
    rememberSentMarketingOptIn('k', 'a1', true, storage, OPT_IN_FREEZE_TTL_MS - 1);
    expect(readSentMarketingOptIn('k', 'a1', storage, OPT_IN_FREEZE_TTL_MS)).toBeNull();
  });

  it('ignores malformed storage instead of throwing', () => {
    const storage = memory();
    storage.setItem('k', '{not json');
    expect(readSentMarketingOptIn('k', 'a1', storage)).toBeNull();
    storage.setItem('k', JSON.stringify({ a1: { optIn: 'yes', at: Date.now() } }));
    expect(readSentMarketingOptIn('k', 'a1', storage)).toBeNull();
    storage.setItem('k', JSON.stringify(['a1']));
    expect(readSentMarketingOptIn('k', 'a1', storage)).toBeNull();
  });
});

describe('cartShippingEstimate', () => {
  afterEach(() => {
    freeShipping.threshold = {};
  });

  it('is the base fee without a threshold', () => {
    expect(cartShippingEstimate({ currency: 'pln', base: 65, subtotal: 10_000, discount: 0 })).toBe(65);
  });

  it('waives the fee once subtotal − discount reaches the threshold, like checkout', () => {
    freeShipping.threshold = { pln: 500 };
    expect(cartShippingEstimate({ currency: 'pln', base: 65, subtotal: 499, discount: 0 })).toBe(65);
    expect(cartShippingEstimate({ currency: 'pln', base: 65, subtotal: 500, discount: 0 })).toBe(0);
    // A promo that drops the net below the line brings the fee back.
    expect(cartShippingEstimate({ currency: 'pln', base: 65, subtotal: 520, discount: 52 })).toBe(65);
    expect(cartShippingEstimate({ currency: 'pln', base: 65, subtotal: 600, discount: 60 })).toBe(0);
  });

  it("reads the cart currency's own threshold", () => {
    freeShipping.threshold = { eur: 120 };
    expect(cartShippingEstimate({ currency: 'eur', base: 15, subtotal: 120, discount: 0 })).toBe(0);
    expect(cartShippingEstimate({ currency: 'gbp', base: 13, subtotal: 120, discount: 0 })).toBe(13);
  });
});

describe('parsePromoRule', () => {
  it('keeps a percent rule and converts a fixed amount to major units', () => {
    expect(parsePromoRule({ kind: 'percent', percent: 10 })).toEqual({ kind: 'percent', percent: 10 });
    expect(parsePromoRule({ kind: 'fixed', amount: 4_500 })).toEqual({ kind: 'fixed', amount: 45 });
  });

  it('drops anything malformed', () => {
    for (const raw of [undefined, null, 'x', {}, { kind: 'percent' }, { kind: 'percent', percent: -1 }, { kind: 'fixed', amount: Number.NaN }, { kind: 'bogo' }]) {
      expect(parsePromoRule(raw)).toBeUndefined();
    }
  });
});
