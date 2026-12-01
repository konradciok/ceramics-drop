import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PromoCode } from './promo';

// The threshold seam every surface reads; the pure helpers stay real.
const threshold = vi.hoisted(() => ({ value: null as number | null }));
vi.mock('./free-shipping', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./free-shipping')>();
  return { ...actual, freeShippingThreshold: () => threshold.value };
});

const { checkoutCharge } = await import('./checkout-charge');
const { computePromoDiscountMinor } = await import('./promo');

const promo = (overrides: Partial<PromoCode> = {}): PromoCode => ({
  id: 'p1',
  code: 'TEN',
  kind: 'percent',
  percent: 10,
  amount_pln: null,
  amount_eur: null,
  amount_gbp: null,
  applies_to: 'all',
  active: true,
  starts_at: null,
  expires_at: null,
  max_redemptions: null,
  newsletter_welcome: false,
  campaign: null,
  source: 'admin',
  source_order_id: null,
  ...overrides,
});

describe('checkoutCharge', () => {
  beforeEach(() => {
    threshold.value = null;
  });

  it('charges the base fee with no threshold, exactly as before', () => {
    expect(checkoutCharge({ currency: 'pln', subtotalMinor: 100_000, baseShippingMinor: 6_500, promo: null })).toEqual({
      shipping: 6_500,
      discount: 0,
      total: 106_500,
      shippingWaived: false,
    });
  });

  it.each([
    ['just below', 49_999, 6_500],
    ['exactly at', 50_000, 0],
    ['above', 50_001, 0],
  ])('%s the threshold', (_, subtotalMinor, shipping) => {
    threshold.value = 500;
    const charge = checkoutCharge({ currency: 'pln', subtotalMinor, baseShippingMinor: 6_500, promo: null });
    expect(charge.shipping).toBe(shipping);
    expect(charge.total).toBe(subtotalMinor + shipping);
    expect(charge.shippingWaived).toBe(shipping === 0);
  });

  it('measures the threshold after the promo discount: a code that pushes the cart below it keeps shipping', () => {
    threshold.value = 500;
    // 520 zł − 10% = 468 zł net < 500 zł.
    const charge = checkoutCharge({ currency: 'pln', subtotalMinor: 52_000, baseShippingMinor: 6_500, promo: promo() });
    expect(charge).toEqual({ shipping: 6_500, discount: 5_200, total: 53_300, shippingWaived: false });
  });

  it('waives shipping when the net stays above the threshold, with the discount unchanged', () => {
    threshold.value = 500;
    const p = promo();
    const charge = checkoutCharge({ currency: 'pln', subtotalMinor: 60_000, baseShippingMinor: 6_500, promo: p });
    expect(charge).toEqual({ shipping: 0, discount: 6_000, total: 54_000, shippingWaived: true });
    // The recompute against zero shipping cannot move the discount: the net is
    // above the threshold, which is far above the Stripe minimum.
    expect(computePromoDiscountMinor(p, 60_000, 6_500, 'pln')).toBe(charge.discount);
  });

  it('a fixed-amount code at the threshold edge keeps the Stripe-minimum clamp intact', () => {
    threshold.value = 120;
    // 130 € − 10 € = 120 € net: qualifies, and 10 € is nowhere near the clamp.
    const charge = checkoutCharge({
      currency: 'eur',
      subtotalMinor: 13_000,
      baseShippingMinor: 1_500,
      promo: promo({ kind: 'fixed', percent: null, amount_eur: 1_000 }),
    });
    expect(charge).toEqual({ shipping: 0, discount: 1_000, total: 12_000, shippingWaived: true });
  });

  it('reads the threshold of the charged currency, in whole units', () => {
    threshold.value = 110;
    expect(checkoutCharge({ currency: 'gbp', subtotalMinor: 11_000, baseShippingMinor: 1_300, promo: null }).shipping).toBe(0);
    expect(checkoutCharge({ currency: 'gbp', subtotalMinor: 10_999, baseShippingMinor: 1_300, promo: null }).shipping).toBe(1_300);
  });

  it('a zero base fee (gift cards, free pickup) is never reported as waived', () => {
    threshold.value = 1;
    expect(checkoutCharge({ currency: 'pln', subtotalMinor: 50_000, baseShippingMinor: 0, promo: null })).toEqual({
      shipping: 0,
      discount: 0,
      total: 50_000,
      shippingWaived: false,
    });
  });
});
