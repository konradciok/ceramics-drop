/**
 * Free-shipping threshold: delivery is waived once the order's net
 * merchandise reaches a per-currency amount.
 *
 * "Net merchandise" is the ceramic subtotal minus the promo discount (owner
 * decision D2, docs/plans/2026-11-27-benchmark-aov-plan.md), so a code and the
 * threshold cannot stack into free delivery on a cart that only crossed the
 * line before its discount. A gift-card balance is a payment method, not a
 * discount, and never lowers it.
 *
 * Four surfaces derive shipping and must agree: the checkout charge
 * (src/lib/checkout-charge.ts), the cart estimate (cartShippingEstimate in
 * src/lib/checkout-client.ts), the PDP quote (src/lib/pdp-delivery.ts) and
 * JSON-LD (src/lib/seo/structured-data.ts). Each reads the threshold through
 * `freeShippingThreshold()` — the one seam tests mock — and applies it with
 * the pure helpers below.
 *
 * Pure and client-safe: no env reads, no server imports.
 */
import type { Currency } from './currency';

/**
 * Whole major units per currency; `null` = no threshold (delivery is always
 * charged). One value per currency for every destination zone (D3).
 *
 * Owner decision D1, 2026-12-01: 500 zł / 120 € / 110 £. The terms of sale
 * (`terms.s3P`) and /dostawa-i-zwroty quote these values, so changing one is
 * a copy change too — and setting one to `null` needs a terms edit first
 * (src/i18n/messages.test.ts guards it).
 */
export const FREE_SHIPPING_THRESHOLD: Readonly<Record<Currency, number | null>> = {
  pln: 500,
  eur: 120,
  gbp: 110,
};

/** The threshold for a currency, in whole major units, or `null` when unset. */
export function freeShippingThreshold(currency: Currency): number | null {
  return FREE_SHIPPING_THRESHOLD[currency] ?? null;
}

/** A major-unit threshold in minor units (grosze / euro-cents / pence). */
export function thresholdToMinor(threshold: number | null): number | null {
  return threshold === null ? null : Math.round(threshold * 100);
}

/**
 * Whether `netMerchandise` (subtotal − promo discount) earns free delivery.
 * `netMerchandise` and `threshold` must be in the same units.
 */
export function qualifiesForFreeShipping(netMerchandise: number, threshold: number | null): boolean {
  return threshold !== null && netMerchandise >= threshold;
}

/** The delivery fee after the threshold: `base` unless the order qualifies. */
export function shippingAfterThreshold(base: number, netMerchandise: number, threshold: number | null): number {
  return qualifiesForFreeShipping(netMerchandise, threshold) ? 0 : base;
}

export type FreeShippingProgress = {
  /** How much more merchandise unlocks free delivery (0 once unlocked). */
  remaining: number;
  /** Progress towards the threshold, clamped to 0–1. */
  ratio: number;
  unlocked: boolean;
};

/** Progress towards free delivery, or `null` when there is no threshold. */
export function freeShippingProgress(netMerchandise: number, threshold: number | null): FreeShippingProgress | null {
  if (threshold === null) return null;
  const net = Math.max(0, netMerchandise);
  const unlocked = qualifiesForFreeShipping(net, threshold);
  return {
    remaining: unlocked ? 0 : threshold - net,
    ratio: threshold > 0 ? Math.min(1, net / threshold) : 1,
    unlocked,
  };
}

/**
 * How an applied promo scales with the cart, in the cart's MAJOR units — what
 * the cart needs to price the next piece. A percent code also discounts any
 * piece added to reach the threshold; a fixed code does not grow.
 */
export type PromoRule = { kind: 'percent'; percent: number } | { kind: 'fixed'; amount: number };

/**
 * Merchandise (gross, before the promo) still to add before the order reaches
 * the threshold: the cart's free-delivery prompt and the add-on ranking both
 * use it. `subtotal` and `discount` describe the cart now (`discount` may lag a
 * just-added piece; the promo rule covers that). Without a rule it is the net
 * gap. With one it is the larger of the net gap and the gross amount that
 * still lands at the threshold after the promo takes its share, so a top-up it
 * recommends really qualifies at checkout. Returns 0 once reached, `null` with
 * no threshold or when no top-up can ever reach it (a 100 % code).
 */
export function merchandiseToFreeShipping({
  subtotal,
  discount,
  threshold,
  promo,
}: {
  subtotal: number;
  discount: number;
  threshold: number | null;
  promo?: PromoRule | null;
}): number | null {
  if (threshold === null) return null;
  let gap = threshold - (subtotal - discount);
  if (promo?.kind === 'percent') {
    if (promo.percent >= 100) return null;
    gap = Math.max(gap, threshold / (1 - promo.percent / 100) - subtotal);
  } else if (promo?.kind === 'fixed') {
    gap = Math.max(gap, threshold + promo.amount - subtotal);
  }
  return Math.max(0, gap);
}
