import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { getStripe } from '@/lib/stripe';
import { getSupabaseAdmin } from '@/lib/supabase';
import { validateCart } from '@/lib/checkout';
import { currencyFromCookieHeader, toChargeableCurrency } from '@/lib/currency';
import { loadActivePrivateSale, normalizeToken, INVALID_TOKEN_SENTINEL } from '@/lib/private-sale';
import { releaseOrphanedCheckoutHold, type CheckoutHoldRelease } from '@/lib/piece-release';
import { validateDelivery } from '@/lib/delivery/validate';
import {
  DESTINATIONS,
  PRIMARY_DESTINATION_COUNTRY,
  checkoutCountries,
  type DestinationCountry,
} from '@/lib/delivery/destinations';
import type { DeliveryAddress, DeliveryContact } from '@/lib/delivery/types';
import type { DeliveryPoint } from '@/lib/carriers/types';
import { verifyCheckoutServicePoint } from '@/server/checkout-service-point';
import { shippingOfCurrency, toMinor } from '@/lib/pricing';
import {
  normalizePromoCode,
  fetchPromoByCode,
  checkPromoEligibility,
  type PromoCode,
} from '@/lib/promo';
import { checkoutCharge } from '@/lib/checkout-charge';
import { getShippingRatesForCheckout } from '@/lib/shipping-rates/get';
import { deliveryRatesFor } from '@/lib/shipping-rates/delivery-rates';
import { validateGiftCardContact } from '@/lib/gift-cards';
import { normalizeGiftCardCode } from '@/lib/gift-card-balance';
import { getClientIp } from '@/lib/client-ip';
import { createCheckoutRateLimiter } from '@/lib/checkout-rate-limit';
import { readConsent } from '@/components/consent/consent-mode';
import {
  applyAuthAntiCacheHeaders,
  CHECKOUT_AUTH_REFRESH_TIMEOUT_MS,
  resolveSessionWithRefresh,
} from '@/lib/auth/session';
import type { AuthCookie } from '@/lib/auth/supabase-server';
import { SITE_URL } from '@/lib/site';
import { sendCheckoutStartedEvent } from '@/lib/resend-events';
import { isUuid } from '@/lib/uuid';
import type { CheckoutAmounts } from '@/lib/checkout-client';
import type { MarketingContext } from '@/lib/marketing/context';
import { normalizeGaSessionId, resolveGaClientId, sanitizeGoogleClickId } from '@/lib/marketing/context';

export const dynamic = 'force-dynamic';

const RESERVE_TTL_SECS = 900; // 15-minute hold
const PG_UNIQUE_VIOLATION = '23505';
const checkoutRateLimiter = createCheckoutRateLimiter();
// x-forwarded-for is spoofable off-Cloudflare, so only trust it outside production.
const TRUST_FORWARDED_IP = process.env.NODE_ENV !== 'production';

export async function POST(req: Request) {
  // Throttle before any reservation / Stripe work. In prod a missing IP shares one
  // "unknown" bucket instead of bypassing the limiter; in dev we fail open.
  const clientIp = getClientIp(req, { trustForwarded: TRUST_FORWARDED_IP })?.trim() || null;
  const rateKey = clientIp ?? (TRUST_FORWARDED_IP ? null : 'unknown');
  const rate = checkoutRateLimiter.allow(rateKey);
  if (!rate.ok) {
    console.warn('checkout: rate_limited', { hasIp: Boolean(clientIp) });
    return NextResponse.json(
      { error: 'rate_limited' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } },
    );
  }

  // Loosely typed: validateCart / validateDelivery narrow the fields at runtime.
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }

  // Persist the buyer's locale so the shipping-confirmation email can be localised.
  const VALID_LOCALES = ['pl', 'en', 'es', 'de'] as const;
  const locale: string =
    typeof body.locale === 'string' && (VALID_LOCALES as readonly string[]).includes(body.locale)
      ? body.locale
      : 'pl';
  const cookieHeader = req.headers.get('cookie') ?? '';
  // Currency is a per-request concern driven by the `currency_pref` cookie, not
  // the locale. Clamp to the launched, sellable currencies (pln/eur/gbp);
  // anything else maps to EUR.
  const chargeCurrency = toChargeableCurrency(currencyFromCookieHeader(locale, cookieHeader));

  // Customer accounts (§4.2): best-effort session resolve so a signed-in
  // buyer's order carries user_id. Runs BEFORE any stateful work (reservation /
  // PaymentIntent) and is bounded by a hard deadline, so Supabase Auth latency
  // or an outage can never block payment — worst case this order is anonymous.
  // Anonymous visitors skip on a cookie-presence check (no I/O); a fresh token
  // verifies locally; an expired one gets ONE bounded refresh attempt — this
  // matters for Apple private-relay users, whose past guest orders can never
  // be email-backfilled, so checkout-time association is their only link.
  // Rotated cookies (if any) must ride whichever response goes out below
  // (every later return goes through `respond`).
  let sessionUserId: string | null = null;
  let authCookies: AuthCookie[] = [];
  try {
    const session = await resolveSessionWithRefresh(cookieHeader, {
      refreshTimeoutMs: CHECKOUT_AUTH_REFRESH_TIMEOUT_MS,
    });
    sessionUserId = session.user?.id ?? null;
    authCookies = session.setCookies;
  } catch {
    sessionUserId = null;
    authCookies = [];
  }
  const respond = (payload: unknown, init?: ResponseInit): NextResponse => {
    const response = NextResponse.json(payload, init);
    if (authCookies.length > 0) {
      for (const cookie of authCookies) {
        response.cookies.set(cookie.name, cookie.value, cookie.options);
      }
      applyAuthAntiCacheHeaders(response.headers);
    }
    return response;
  };

  const valid = await validateCart(body.ids, chargeCurrency);
  if (!valid.ok) return respond({ error: valid.reason }, { status: 400 });

  const ids = valid.items.map((i) => i.product_id);
  // Only ceramics carry a piece_state row to reserve; gift cards do not.
  // validateCart guarantees a cart is all-ceramic or all-gift-card (no mixing).
  const ceramicIds = valid.items.filter((i) => !i.giftCardTierId).map((i) => i.product_id);
  const hasGiftCards = valid.items.some((i) => i.giftCardTierId != null);
  // Delivery details are collected before payment (ceramic/InPost contract).
  // Gift cards have no delivery at all — the buyer always receives the code
  // themselves, so only a name + email are collected (no address, no method).
  let method: 'paczkomat' | 'kurier' | 'odbior';
  let contact: DeliveryContact;
  let target_point: string | undefined;
  let address: DeliveryAddress | undefined;
  let country: DestinationCountry | undefined;
  let service_point_id: string | undefined;
  if (hasGiftCards) {
    const gc = validateGiftCardContact(body);
    if (!gc.ok) return respond({ error: gc.reason }, { status: 400 });
    // Reuse 'odbior' as the neutral "no physical delivery" method — it already
    // yields 0 shipping in every currency and needs no address/phone. The real
    // discriminator for downstream fulfilment logic is fulfilmentType below.
    method = 'odbior';
    contact = { first_name: gc.contact.first_name, last_name: gc.contact.last_name, email: gc.contact.email, phone: gc.contact.phone ?? '' };
  } else {
    const delivery = validateDelivery(body, { countries: checkoutCountries() });
    if (!delivery.ok) return respond({ error: delivery.reason }, { status: 400 });
    ({ method, contact, target_point, address, country, service_point_id } = delivery.delivery);
  }
  const fulfilmentType = hasGiftCards ? 'giftcard' : method === 'odbior' ? 'pickup' : 'inpost';
  const destination = fulfilmentType === 'inpost' ? DESTINATIONS[country ?? PRIMARY_DESTINATION_COUNTRY] : null;

  // A Sendcloud point is re-read from Sendcloud before anything is reserved:
  // its carrier, country and address come from there, never from the browser.
  let deliveryPoint: DeliveryPoint | null = null;
  if (destination?.channel === 'sendcloud') {
    const checked = await verifyCheckoutServicePoint(service_point_id ?? '', destination);
    if (!checked.ok) {
      return checked.reason === 'unavailable'
        ? respond({ error: 'delivery_point_check_failed' }, { status: 503 })
        : respond({ error: 'invalid_delivery_point' }, { status: 400 });
    }
    deliveryPoint = checked.point;
    // The carrier's own point code, as staff and the emails know a locker.
    target_point = checked.point.code ?? checked.point.id;
  }

  // Carrier orders record where they ship, which integration ships them and
  // (Sendcloud) the point as Sendcloud described it. Pickup and gift cards
  // ship nothing, so all three stay NULL.
  const shipmentRouting = destination
    ? { delivery_country: destination.country, shipping_channel: destination.channel, delivery_point: deliveryPoint }
    : { delivery_country: null, shipping_channel: null, delivery_point: null };

  // InPost courier is domestic only.
  if (address && address.country_code !== 'PL') {
    return respond({ error: 'invalid_delivery' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();

  // Promo code (optional). Validated server-side BEFORE any reservation or PI
  // work, so every failure path leaves no hold, no order row, no PaymentIntent
  // behind.
  // Fail closed: a present-but-ineligible code is a hard error — the request
  // never silently charges full price. The atomic redemption claim runs later
  // (after the orders insert — its FK requires the row) as the last gate
  // before the success response.
  let promo: PromoCode | null = null;
  if (body.promo_code != null && hasGiftCards) {
    // Deliberately unsupported: a promo code discounting a gift-card purchase
    // would let a buyer mint a code worth MORE than they paid (the minted
    // code is always the tier's full face value) — an arbitrage the existing
    // no-stacking promo design was never meant to cover.
    return respond({ error: 'invalid_promo', reason: 'wrong_track' }, { status: 400 });
  }
  if (body.promo_code != null) {
    const code = normalizePromoCode(body.promo_code);
    if (!code) {
      return respond({ error: 'invalid_promo', reason: 'not_found' }, { status: 400 });
    }
    const { promo: found, redemptionCount } = await fetchPromoByCode(supabase, code);
    const eligibility = checkPromoEligibility(found, 'ceramics', redemptionCount);
    if (!eligibility.ok) {
      if (eligibility.reason === 'exhausted') {
        return respond({ error: 'promo_exhausted' }, { status: 409 });
      }
      return respond({ error: 'invalid_promo', reason: eligibility.reason }, { status: 400 });
    }
    promo = eligibility.promo;
  }

  const unitPrices = valid.items.map((i) => i.unit_price);
  const subtotalMinor = unitPrices.reduce((s, v) => s + v, 0);
  // Shipping is explicit — the discount applies to the merchandise subtotal
  // only, so shipping can no longer be derived later as `amount − subtotal`.
  //
  // Priced from the CMS-published rates, read here exactly once. It never
  // throws: shipping has a safe value to charge in every outage tier
  // (ultimately the code constants, see src/lib/shipping-rates/
  // last-known-good.ts), so a Supabase hiccup degrades the rate rather than
  // blocking the purchase.
  const shippingRates = await getShippingRatesForCheckout();
  let baseShipMinor: number;
  if (hasGiftCards) {
    // Gift cards have no physical delivery at all — the buyer always receives
    // the code themselves. `method` is the 'odbior' sentinel here (see the
    // fulfilmentType block above), not a delivery choice the buyer made, so its
    // price must never be charged. That used to be safe implicitly, because
    // SHIPPING_*.odbior were hardcoded zeros; as of the /v1/shipping-rates
    // cutover odbior_pln/eur/gbp are operator-editable, and a non-zero
    // studio-pickup price would otherwise silently start charging gift-card
    // orders shipping. Zero here is a property of the fulfilment type, not a
    // value read from any price list.
    baseShipMinor = 0;
  } else {
    // Domestic (InPost), including a genuine 'odbior' studio pickup. The three
    // per-currency price lists are independently maintained, exactly as the
    // SHIPPING_PLN/EUR/GBP constants always were — never FX-derived.
    // Locker price by the destination's zone (lockers resource).
    baseShipMinor = toMinor(
      shippingOfCurrency(chargeCurrency, method, deliveryRatesFor(shippingRates, destination?.country ?? PRIMARY_DESTINATION_COUNTRY)),
    );
  }
  // The free-shipping threshold (measured after the promo discount) and the
  // discount's shipping-aware Stripe-minimum clamp, in the one order that
  // keeps them consistent — see src/lib/checkout-charge.ts. Private-sale and
  // gift-card-balance checkouts are priced by this same block.
  const {
    shipping: shipMinor,
    discount: discountMinor,
    total: amount,
  } = checkoutCharge({ currency: chargeCurrency, subtotalMinor, baseShippingMinor: baseShipMinor, promo });

  // The figures the charge is actually built from, handed back on every
  // success response so the cart can stop showing its own estimate the moment
  // a PaymentIntent exists.
  //
  // The cart computes its summary from the CODE-default rate tables; the
  // amounts above come from the CMS-published bundle read at the top of this
  // handler. A publish between page load and pay moves one and not the other,
  // and the buyer would otherwise look at one total while Stripe charged
  // another — the same desync the promo row is already frozen against
  // (CartView.tsx, the `clientSecret` guard on promo removal).
  //
  // These are minor units in `chargeCurrency`, which travels with them: the
  // header currency switcher stays live behind the mounted Stripe form, so a
  // number without its currency could be re-rendered under the wrong symbol.
  // Nested under one key on purpose — it is a single atomic snapshot, and it
  // keeps the legacy top-level `discount` field-presence rule below intact.
  const amounts: CheckoutAmounts = {
    currency: chargeCurrency,
    subtotal: subtotalMinor,
    shipping: shipMinor,
    discount: discountMinor,
    total: amount,
  };

  // A stable client-supplied attemptId lets a retried/duplicated POST (network
  // retry, second tab) re-enter its own reservation and PaymentIntent instead
  // of 409-ing itself (F4). It's unguessable (122 random bits from
  // crypto.randomUUID()), so the format check below is the only validation
  // needed before trusting it as the order id.
  const rawAttemptId = typeof body.attemptId === 'string' ? body.attemptId : null;
  const orderId = isUuid(rawAttemptId) ? rawAttemptId : crypto.randomUUID();
  const mode = await supabase.rpc('claim_checkout_payment_mode', { p_order_id: orderId, p_mode: body.gift_card_code != null ? 'balance' : 'cash' });
  if (mode.error) return respond({ error: 'checkout_in_progress' }, { status: 409 });
  if (mode.data !== true) return respond({ error: 'gift_card_attempt_conflict' }, { status: 409 });

  // A private-sale token unlocks buying specific already-`sold` pieces via a secret
  // link, without relisting them in the shop. It uses a dedicated atomic RPC that
  // requires the cart to exactly match the link's bundle; normal carts reserve as usual.
  const privateSaleToken = normalizeToken(body.private_sale_token);
  let privateSaleId: string | null = null;

  // Private-sale links re-offer already-sold ceramic pieces; gift cards are
  // not pieces at all. Reject before any reservation is attempted.
  if (privateSaleToken && hasGiftCards) {
    return respond({ error: 'private_sale_giftcards_unsupported' }, { status: 400 });
  }

  const consent = readConsent(cookieHeader) === 'granted' ? 'granted' : 'denied';
  // Explicit opt-in checkbox (unticked by default) — only a literal `true`
  // counts. Recorded with its timestamp in both consent branches below.
  const capturedAt = new Date().toISOString();
  const emailOptIn = body.marketing_email_opt_in === true;
  const emailOptInFields = { email_opt_in: emailOptIn, email_opt_in_at: emailOptIn ? capturedAt : null };
  const mc = (body.marketing_cookies ?? {}) as Record<string, unknown>;
  const str2 = (v: unknown, max = 256) => {
    if (typeof v !== 'string') return null;
    const s = v.trim();
    if (!s || s.length > max) return null;
    return s;
  };
  // The Origin header is client-controlled. It ends up in the abandoned-checkout
  // email's cart link (sent from the studio's domain to whatever address the
  // POST names) and in Meta CAPI's event_source_url, so it is trusted only when
  // it is this request's own origin — the shop's page fetching its own API, on
  // prod, a preview deploy or localhost. Anything else falls back to SITE_URL.
  const requestOrigin = req.headers.get('origin');
  const origin = requestOrigin && requestOrigin === new URL(req.url).origin ? requestOrigin : SITE_URL;
  const localePrefix = locale !== 'pl' ? `/${locale}` : '';
  const eventSourceUrl = `${origin}${localePrefix}/koszyk/return`;
  // consent === 'denied' → only consent + captured_at are legitimate to keep; ad
  // identifiers (fbp/fbc/ga_*/gclid/gbraid/wbraid) and IP/UA have no purpose once the visitor has
  // declined tracking, so they're dropped rather than merely flagged.
  const marketing: MarketingContext =
    consent === 'granted'
      ? {
          consent,
          fbp: str2(mc.fbp),
          fbc: str2(mc.fbc),
          ga_client_id: resolveGaClientId(str2(mc.ga_client_id)),
          // Client-sent; only a bare numeric id stitches the MP purchase to its session.
          ga_session_id: normalizeGaSessionId(str2(mc.ga_session_id)),
          gclid: sanitizeGoogleClickId(mc.gclid),
          gbraid: sanitizeGoogleClickId(mc.gbraid),
          wbraid: sanitizeGoogleClickId(mc.wbraid),
          ip: clientIp,
          user_agent: req.headers.get('user-agent'),
          event_source_url: eventSourceUrl,
          captured_at: capturedAt,
          ...emailOptInFields,
        }
      : {
          consent,
          fbp: null,
          fbc: null,
          ga_client_id: null,
          ga_session_id: null,
          gclid: null,
          gbraid: null,
          wbraid: null,
          ip: null,
          user_agent: null,
          event_source_url: null,
          captured_at: capturedAt,
          ...emailOptInFields,
        };

  if (body.gift_card_code != null) {
    const { checkoutWithGiftCard } = await import('@/server/gift-card-checkout');
    const code = normalizeGiftCardCode(body.gift_card_code);
    if (!code) return respond({ error: 'gift_card_invalid' }, { status: 400 });
    if (hasGiftCards || promo) return respond({ error: 'gift_card_excluded' }, { status: 400 });
    if (!isUuid(rawAttemptId)) return respond({ error: 'attempt_id_required' }, { status: 400 });
    try {
      if (privateSaleToken) {
        const sale = await loadActivePrivateSale(supabase, privateSaleToken);
        if (!sale) return respond({ error: 'invalid_token' }, { status: 410 });
        privateSaleId = sale.id;
      }
      const { env, ctx } = getCloudflareContext();
      const result = await checkoutWithGiftCard({
        code, privateToken: privateSaleToken,
        deps: { supabase, stripe: getStripe(), env, ctx },
        order: {
          id: orderId, currency: chargeCurrency, subtotal: subtotalMinor, shipping: shipMinor, total: amount,
          shipping_method: method, delivery_method: method, fulfilment_type: fulfilmentType,
          email: contact.email, receiver_first_name: contact.first_name, receiver_last_name: contact.last_name,
          receiver_phone: contact.phone || null, inpost_target_point: target_point ?? null,
          shipping_address: address ?? null, locale, private_sale_id: privateSaleId, user_id: sessionUserId,
          marketing, ...shipmentRouting,
        },
        items: valid.items.map(i => ({ product_id: i.product_id, unit_price: i.unit_price, variant: null })),
      });
      // Same summary renders behind a gift-card-funded checkout, so it gets
      // the same authoritative figures. `total` here is still the full order
      // total; the gift-card/cash split rides `result` as it always did.
      return respond({ ...result, amounts }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      const publicErrors = ['gift_card_invalid','gift_card_empty','gift_card_currency','gift_card_excluded','gift_card_attempt_conflict','order_attempt_conflict','ceramic_unavailable'];
      if (publicErrors.includes(reason)) return respond({ error: reason }, { status: 409 });
      console.error('[gift-card-checkout] Retry required', { orderId });
      return respond({ error: 'gift_card_unavailable' }, { status: 503 });
    }
  }


  // Frees this attempt's hold unless a live order owns it. Two POSTs with the
  // same attemptId share one order id, so one hold: a request that failed at
  // Stripe cannot tell a dead twin from one that holds its PaymentIntent and
  // is about to insert its order. The RPC frees nothing while a pending or
  // paid order exists, and every checkout re-takes its hold after the orders
  // insert (`confirm the hold` below), so the two serialise on the piece rows
  // and a twin's live hold is never freed. Only rows still `reserved` are
  // touched; private-sale holds return to `sold`, normal holds to `available`.
  // Release failures are logged, not thrown, and read as 'failed' (nothing
  // known to be freed) — the response the caller is about to send must still
  // go out.
  const releaseOwnHold = (): Promise<CheckoutHoldRelease | 'failed'> =>
    releaseOrphanedCheckoutHold(supabase, { id: orderId, private_sale_id: privateSaleId }).catch((err) => {
      console.error('checkout: failed to release hold for order', orderId, err);
      return 'failed' as const;
    });

  // Takes this attempt's hold — or, for the same order id, re-takes and
  // extends it (both RPCs are re-entrant per order id). Used for the
  // reservation below and again to confirm the hold after the orders insert.
  const holdsPieces = Boolean(privateSaleToken) || ceramicIds.length > 0;
  const reserveOwnHold = async (): Promise<{ failed: boolean; conflicts: string[] }> => {
    const { data, error } = privateSaleToken
      ? await supabase.rpc('reserve_private_sale_pieces', {
          p_token: privateSaleToken,
          p_ids: ids,
          p_order_id: orderId,
          p_ttl_secs: RESERVE_TTL_SECS,
        })
      : await supabase.rpc('reserve_pieces', {
          p_ids: ceramicIds,
          p_order_id: orderId,
          p_ttl_secs: RESERVE_TTL_SECS,
        });
    return { failed: Boolean(error), conflicts: Array.isArray(data) ? (data as string[]) : [] };
  };
  const holdLostResponse = (conflicts: string[]) =>
    privateSaleToken && conflicts.includes(INVALID_TOKEN_SENTINEL)
      ? respond({ error: 'private_sale_invalid' }, { status: 410 })
      : respond({ error: 'unavailable', sold: conflicts }, { status: 409 });

  // Reads this attempt's order status. `lookupFailed` means the state is
  // UNKNOWN — a live checkout may own this attempt's hold, so the caller must
  // answer 409 checkout_in_progress (client keeps the attemptId and retries)
  // and must NOT release the hold or cancel any PaymentIntent on a guess.
  const readAttemptStatus = async (context: string) => {
    const { data, error } = await supabase
      .from('orders')
      .select('status')
      .eq('id', orderId)
      .maybeSingle();
    if (error) console.error(`checkout: order status lookup failed ${context}`, orderId, error);
    return {
      status: (data as { status: string } | null)?.status ?? null,
      lookupFailed: Boolean(error),
    };
  };

  // Reserve atomically BEFORE creating the PaymentIntent.
  if (privateSaleToken) {
    const sale = await loadActivePrivateSale(supabase, privateSaleToken);
    if (!sale) return respond({ error: 'private_sale_invalid' }, { status: 410 });
    privateSaleId = sale.id;
  }
  if (holdsPieces) {
    const hold = await reserveOwnHold();
    if (hold.failed) return respond({ error: 'reserve_failed' }, { status: 500 });
    if (hold.conflicts.length > 0) return holdLostResponse(hold.conflicts);
  }
  if (!privateSaleToken && ceramicIds.length > 0) {
    // The hold must be exactly this cart. After a payment-step edit the
    // attempt id can hold more (the hold moved over, then the buyer dropped a
    // line); markPaid only sells the order's line items, but give the extra
    // pieces back now rather than when the payment lands. Best-effort. A
    // same-attempt twin with a different cart can trim a piece this request
    // still wants; the hold confirmation after the orders insert re-takes it
    // or rolls back.
    const { error: trimErr } = await supabase
      .from('piece_state')
      .update({ status: 'available', reserved_until: null, order_id: null })
      .eq('order_id', orderId)
      .eq('status', 'reserved')
      .not('product_id', 'in', `(${ceramicIds.map((id) => JSON.stringify(id)).join(',')})`);
    if (trimErr) {
      console.error('checkout: trimming the hold to the cart failed', trimErr.message);
      Sentry.captureMessage('checkout_hold_trim_failed', { level: 'warning', extra: { order_id: orderId } });
    }
  }

  const stripe = getStripe();
  const stripePmcId = getCloudflareContext().env.STRIPE_PAYMENT_METHOD_CONFIGURATION_ID;
  if (!stripePmcId) {
    console.error('checkout: STRIPE_PAYMENT_METHOD_CONFIGURATION_ID missing');
    Sentry.captureMessage('checkout_missing_pmc_secret');
    await releaseOwnHold();
    return respond({ error: 'stripe_failed' }, { status: 502 });
  }
  let paymentIntent;
  try {
    // No receipt_email here: the buyer gets our own order-confirmation email,
    // and invoices are issued by an external system — a Stripe receipt would
    // be a redundant third document.
    paymentIntent = await stripe.paymentIntents.create(
      {
        amount,
        currency: chargeCurrency,
        payment_method_configuration: stripePmcId,
        metadata: {
          order_id: orderId,
          product_ids: ids.join(','),
          delivery_method: method,
          fulfilment_type: fulfilmentType,
          ...(privateSaleId ? { private_sale_id: privateSaleId } : {}),
          ...(hasGiftCards ? { has_gift_cards: '1', gift_card_tier: valid.items[0].giftCardTierId ?? '' } : {}),
          // Reporting/reconciliation only — the DB owns promo truth.
          ...(promo ? { promo_code: promo.code, promo_id: promo.id } : {}),
        },
      },
      // Same key + same params → Stripe returns the SAME PaymentIntent instead
      // of creating a new one, so a retried POST replays onto the original PI.
      { idempotencyKey: `pi_create_${orderId}` },
    );
  } catch (err) {
    const stripeCode =
      (err as { code?: string } | null)?.code ??
      (err as { raw?: { code?: string } } | null)?.raw?.code;
    if (stripeCode === 'idempotency_key_in_use') {
      // A concurrent POST with this same attemptId is mid-flight: it owns the
      // shared hold and is about to hand its buyer a payable client_secret.
      // Releasing here would relist those pieces under a live payment — a
      // double-sell window. Report in-progress (409) so the client KEEPS its
      // attemptId; a retry click then replays onto the winner's order/PI
      // instead of starting a fresh attempt that 409s against its own hold.
      return respond({ error: 'checkout_in_progress' }, { status: 409 });
    }
    // The SDK's error object carries its class name in `type`
    // ('StripeIdempotencyError') and the API's type in `rawType` / `raw.type`
    // ('idempotency_error'); match on any of them.
    const stripeErr = err as { type?: string; rawType?: string; raw?: { type?: string } } | null;
    const isIdempotencyError =
      stripeErr?.rawType === 'idempotency_error' ||
      stripeErr?.raw?.type === 'idempotency_error' ||
      stripeErr?.type === 'idempotency_error' ||
      stripeErr?.type === 'StripeIdempotencyError';
    if (isIdempotencyError) {
      // Stripe's idempotency keys expire after ~24h, so a retried attemptId can
      // collide as "same key, different params" instead of the in-progress
      // case above. Whether releasing is safe depends on whether THIS attempt
      // still owns a live checkout: check for a pending orders row before
      // deciding.
      const { status, lookupFailed } = await readAttemptStatus('after idempotency_error');
      if (lookupFailed) {
        return respond({ error: 'checkout_in_progress' }, { status: 409 });
      }
      if (status === 'pending') {
        // A live checkout for this attemptId already owns the hold (and
        // possibly a client_secret in flight) — releasing would double-sell.
        // Ask the client to reset its attemptId instead.
        return respond({ error: 'order_conflict' }, { status: 409 });
      }
      // No live order yet. Either a prior attempt died before its orders
      // insert, or a twin POST holds the PaymentIntent and is about to insert
      // — the guarded release frees the hold only in the first case.
      const released = await releaseOwnHold();
      if (released === 'live_order') {
        // order_conflict, not the generic branch's checkout_in_progress, on
        // purpose: idempotency_error means THIS request's PI params differ
        // from the ones the key already holds, so a retry on the kept
        // attemptId can never replay. It would repeat the mismatch, read the
        // now-pending order and land in order_conflict above anyway. After
        // the reset, a fresh attempt that overlaps the twin's pieces gets 409
        // unavailable: the twin (another tab) is checking those pieces out.
        return respond({ error: 'order_conflict' }, { status: 409 });
      }
      if (released === 'failed') {
        // Ownership unknown: the hold may still be a twin's. Keep the
        // attemptId; a retry re-reads the status and releases again.
        return respond({ error: 'checkout_in_progress' }, { status: 409 });
      }
      return respond({ error: 'stripe_failed' }, { status: 502 });
    }
    // Release the hold if Stripe failed, so pieces don't get stuck reserved —
    // unless a twin POST's live order owns it. Then this buyer already has a
    // checkout: 409 in-progress keeps the attemptId, so a retry replays onto
    // that order instead of a fresh attempt colliding with its hold. A failed
    // release leaves ownership unknown, so it answers the same way.
    if ((await releaseOwnHold()) !== 'released') {
      return respond({ error: 'checkout_in_progress' }, { status: 409 });
    }
    return respond({ error: 'stripe_failed' }, { status: 502 });
  }

  const { error: orderErr } = await supabase.from('orders').insert({
    id: orderId,
    payment_intent_id: paymentIntent.id,
    status: 'pending',
    currency: chargeCurrency,
    subtotal: subtotalMinor, // pre-discount; total = subtotal − discount + shipping
    shipping: shipMinor,
    total: amount,
    promo_code: promo?.code ?? null,
    discount: discountMinor,
    shipping_method: method, // legacy NOT NULL column ÔÇö kept in sync with delivery_method
    delivery_method: method,
    // Explicit fulfilment discriminator (Finding 8): which pipeline owns this
    // order. Per-item truth stays order_items.variant.
    fulfilment_type: fulfilmentType,
    email: contact.email,
    receiver_first_name: contact.first_name,
    receiver_last_name: contact.last_name,
    receiver_phone: contact.phone || null,
    inpost_target_point: target_point ?? null,
    shipping_address: address ?? null,
    ...shipmentRouting,
    locale,
    marketing,
    private_sale_id: privateSaleId,
    // Nullable account link (§4.2): the session decides at insert; the
    // contact/email fields above stay exactly as the buyer typed them.
    user_id: sessionUserId,
  });
  // A retried POST with the same attemptId hits this insert a second time and
  // gets a primary-key conflict on the row the first POST already created.
  // That's a replay, not a genuine failure — it must not fall into the
  // rollback below (which would cancel the still-live PI and release the
  // pieces the buyer is mid-payment on).
  let replay = false;
  if (orderErr?.code === PG_UNIQUE_VIOLATION) {
    // Can't tell a live replay from a stale attemptId without the status. The
    // PI above is the SAME live PI if this is a replay (idempotent create), so
    // on a failed lookup canceling or releasing could kill a payment mid-flight.
    const { status, lookupFailed } = await readAttemptStatus('on duplicate insert');
    if (lookupFailed) {
      return respond({ error: 'checkout_in_progress' }, { status: 409 });
    }
    if (status === 'pending') {
      replay = true;
      // Same attemptId and the same PaymentIntent params (Stripe replayed the
      // PI), but the buyer may have picked another point or country after a
      // lost response. Keep the still-unpaid order on their latest choice —
      // the point was re-checked above — instead of the first one.
      const { data: refreshed, error: deliveryErr } = await supabase
        .from('orders')
        .update({ inpost_target_point: target_point ?? null, shipping_address: address ?? null, ...shipmentRouting })
        .eq('id', orderId)
        .eq('status', 'pending')
        .select('id');
      if (deliveryErr || refreshed?.length !== 1) {
        // Never hand out the client_secret for an order whose delivery could
        // not be brought up to date — including one that stopped being
        // pending (paid by the webhook) between the status read and this
        // update, which matches no row. 409 keeps the attemptId; the retry
        // re-reads the status.
        return respond({ error: 'checkout_in_progress' }, { status: 409 });
      }
    } else {
      // The attemptId was already consumed by a different outcome (paid,
      // expired, ...) — not a valid replay of a live checkout. But THIS
      // request's reserve call above re-took a 15-min hold under that stale
      // order id; left in place it would 409 the buyer's next (fresh-attemptId)
      // click against their own orphaned hold. Free it — status-scoped, so a
      // paid order's `sold` pieces are untouched.
      await releaseOwnHold();
      // The PI create above (same idempotency key, expired after ~24h) minted
      // a FRESH PaymentIntent that has no orders row and never will — the
      // abandoned-checkout cron only reaps rows it can find. Best-effort
      // cancel it here so it doesn't strand an unreaped PI. Canceling an
      // already-succeeded PI (replayed after real payment) fails harmlessly
      // into the log below.
      try {
        await stripe.paymentIntents.cancel(paymentIntent.id);
      } catch (cancelErr) {
        console.error(
          'checkout: failed to cancel orphaned PaymentIntent (order_conflict)',
          paymentIntent.id,
          cancelErr,
        );
      }
      return respond({ error: 'order_conflict' }, { status: 409 });
    }
  }
  let itemsErr = null;
  if (!orderErr || replay) {
    // Fresh insert writes the items; a REPLAY backfills them if the first
    // attempt died between the orders insert and this one (Worker isolate
    // kill / eviction). Without the backfill the buyer can pay for an order
    // whose order_items never landed: fulfilment sees an empty cart and the
    // under-fulfilment guard counts expected = 0.
    let shouldInsert = !orderErr;
    if (replay) {
      const { count: existingItems, error: countErr } = await supabase
        .from('order_items')
        .select('order_id', { count: 'exact', head: true })
        .eq('order_id', orderId);
      if (countErr || existingItems == null) {
        // Can't verify the order's items — never hand out the client_secret
        // on that basis. 409 keeps the client's attemptId so it retries.
        return respond({ error: 'checkout_in_progress' }, { status: 409 });
      }
      // The multi-row insert is a single atomic statement, so a healthy prior
      // attempt persisted EXACTLY valid.items.length rows (the attemptId is
      // cart-bound client-side). Zero means the first attempt died before the
      // insert → backfill. Any other count is an anomaly (e.g. duplicated
      // rows from a racing replay) — never hand out the client_secret on it;
      // 409 makes the client reset its attemptId onto a fresh order.
      if (existingItems !== 0 && existingItems !== valid.items.length) {
        return respond({ error: 'order_conflict' }, { status: 409 });
      }
      shouldInsert = existingItems === 0;
    }
    if (shouldInsert) {
      const r = await supabase.from('order_items').insert(
        valid.items.map((i) => ({
          order_id: orderId,
          product_id: i.product_id,
          unit_price: i.unit_price,
          variant: i.giftCardTierId ? { kind: 'giftcard' as const, tierId: i.giftCardTierId } : null,
        })),
      );
      // A concurrent replay of the same attemptId may have backfilled first —
      // that unique violation is success, not a persistence failure.
      itemsErr = r.error?.code === PG_UNIQUE_VIOLATION ? null : r.error;
    }
  }
  if ((orderErr && !replay) || itemsErr) {
    // Persisting the order failed — undo so we never collect money without a record.
    try {
      await stripe.paymentIntents.cancel(paymentIntent.id);
    } catch (cancelErr) {
      // The PI is now orphaned (live, uncanceled) — surface it so it can be
      // canceled manually instead of silently expiring.
      console.error('checkout: failed to cancel orphaned PaymentIntent', paymentIntent.id, cancelErr);
    }
    if (itemsErr) {
      // The orders row was inserted but its items weren't. Left as 'pending'
      // it would poison a retry of the same attemptId: the replay branch above
      // would read it as a live checkout and hand back this now-canceled PI's
      // client_secret. Mark it failed so a retry lands in order_conflict.
      await supabase.from('orders').update({ status: 'failed' }).eq('id', orderId);
    }
    await releaseOwnHold();
    return respond({ error: 'order_persist_failed' }, { status: 500 });
  }

  // Confirm the hold now that this attempt's order row exists, before any
  // client_secret goes out. A twin POST with the same attemptId that failed
  // at Stripe may have released the hold between our reservation and our
  // orders insert (it saw no order yet). The guarded release and this call
  // lock the same piece rows, so either the release saw our order and freed
  // nothing, or this call finds the rows freed and re-takes them — or finds
  // them taken by another buyer and never hands out the client_secret.
  if (holdsPieces) {
    const hold = await reserveOwnHold();
    if (hold.failed) {
      // The hold cannot be proven. Keep the order and the PI (a twin may be
      // handing this PI to the buyer); 409 keeps the attemptId, so a retry
      // replays and confirms again.
      Sentry.captureMessage('checkout_hold_confirm_failed', { level: 'warning', extra: { order_id: orderId, replay } });
      return respond({ error: 'checkout_in_progress' }, { status: 409 });
    }
    if (hold.conflicts.length > 0) {
      // The race this confirmation guards against, observed: the hold was
      // freed between the reservation and the orders insert (a same-attempt
      // twin, or an expired TTL) and someone else holds a piece now.
      Sentry.captureMessage('checkout_hold_lost', {
        level: 'warning',
        extra: { order_id: orderId, replay, conflicts: hold.conflicts },
      });
      if (!replay) {
        // This request created the order: undo it like the other rollbacks.
        // Mark it failed FIRST, and only while it is still pending: a replay
        // of this attemptId refreshes the order under the same `pending`
        // guard before it answers, so once this lands no replay can hand out
        // the client_secret of the PI canceled below. If the order is no
        // longer pending (a twin's replay handed the PI out and it got paid),
        // leave the PI alone — markPaid's under-fulfilment refund owns it.
        const { data: failedRows, error: failErr } = await supabase
          .from('orders')
          .update({ status: 'failed' })
          .eq('id', orderId)
          .eq('status', 'pending')
          .select('id');
        if (failErr) {
          // The order is still replayable: keep it, the PI and the attemptId.
          console.error('checkout: failed to mark the order failed after losing the hold', orderId, failErr);
          return respond({ error: 'checkout_in_progress' }, { status: 409 });
        }
        if (failedRows?.length === 1) {
          try {
            await stripe.paymentIntents.cancel(paymentIntent.id);
          } catch (cancelErr) {
            console.error('checkout: failed to cancel PaymentIntent after losing the hold', paymentIntent.id, cancelErr);
          }
          await releaseOwnHold();
        }
      }
      // On a replay the first response may already have handed this PI to
      // the buyer: never cancel it here (same rule as the promo replay
      // branch below). Without a hold, markPaid refunds a payment, and the
      // abandoned-checkout sweep expires the order.
      return holdLostResponse(hold.conflicts);
    }
  }

  // Atomic redemption claim — the last gate before the success response. It
  // must run AFTER the orders insert (promo_redemptions.order_id FK) and runs
  // on replays too (the RPC is re-entrant for the same order+promo). Failure
  // means the promo can no longer be honored (capacity raced away, or the
  // order holds a claim for a different promo after a code change without an
  // attemptId reset) — never respond success with an unclaimed promo, so undo
  // all three artifacts exactly like the order_persist_failed branch: cancel
  // the PI, mark the order failed (a retried attemptId then lands in
  // order_conflict), release the hold.
  if (promo) {
    const { data: claimed, error: claimErr } = await supabase.rpc('claim_promo_redemption', {
      p_promo_id: promo.id,
      p_order_id: orderId,
    });
    if (claimErr || claimed !== true) {
      if (replay) {
        // Same danger as the readAttemptStatus lookupFailed branch above: on a
        // replay this PI may already be in the buyer's hands from the original
        // request's response. The RPC is re-entrant, so a genuine retry should
        // just re-claim cleanly — don't assume failure and kill a live payment;
        // ask the client to retry and let a real exhaustion resolve then.
        return respond({ error: 'checkout_in_progress' }, { status: 409 });
      }
      try {
        await stripe.paymentIntents.cancel(paymentIntent.id);
      } catch (cancelErr) {
        console.error(
          'checkout: failed to cancel PaymentIntent after promo claim failure',
          paymentIntent.id,
          cancelErr,
        );
      }
      await supabase.from('orders').update({ status: 'failed' }).eq('id', orderId);
      await releaseOwnHold();
      if (claimErr) {
        console.error('checkout: promo claim RPC failed', orderId, claimErr);
        return respond({ error: 'promo_claim_failed' }, { status: 500 });
      }
      return respond({ error: 'promo_exhausted' }, { status: 409 });
    }
  }

  // Kick off the abandoned-checkout recovery flow (Resend Automation triggered by
  // cart.checkout_started). Best-effort and non-blocking: waitUntil lets it finish
  // after the response so it adds no latency to the pay request, and any Resend
  // failure is logged — never fails checkout. Skipped on a replayed POST — the
  // original POST already fired it for this order.
  if (!replay) {
    try {
      const { ctx } = getCloudflareContext();
      ctx.waitUntil(
        sendCheckoutStartedEvent({
          orderId,
          email: contact.email,
          locale,
          currency: chargeCurrency,
          totalMinor: amount,
          firstName: contact.first_name,
          origin,
        }).catch((err) => console.error('sendCheckoutStartedEvent failed for', orderId, err)),
      );
    } catch (err) {
      console.error('sendCheckoutStartedEvent dispatch failed for', orderId, err);
    }
  }

  // Field-presence rule: `discount` at the top level still appears only when a
  // promo is applied (the client reads it to re-sync its promo preview).
  // `amounts` is unconditional — it is the charge itself, and a summary that
  // only sometimes tracked the charge would be the bug all over again.
  return respond({
    client_secret: paymentIntent.client_secret,
    ...(promo ? { discount: discountMinor } : {}),
    amounts,
  });
}
