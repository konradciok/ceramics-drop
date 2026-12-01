/**
 * What POST /api/checkout charges, in minor units: shipping after the
 * free-shipping threshold, the promo discount, and the total.
 *
 * The order of operations matters because the promo's Stripe-minimum clamp
 * reads shipping (computePromoDiscountMinor):
 *
 *   1. discount against the base delivery fee;
 *   2. shipping waived when subtotal − discount reaches the threshold (D2);
 *   3. if it was waived and a promo applies, the discount recomputed against
 *      zero shipping, so the clamp sees the fee actually charged.
 *
 * Step 3 never changes the discount in practice: net ≥ threshold, and every
 * threshold is far above the Stripe minimum, so the clamp cannot bind. It is
 * recomputed anyway so the charge never depends on that invariant.
 */
import { computePromoDiscountMinor, type PromoCode } from './promo';
import { freeShippingThreshold, qualifiesForFreeShipping, thresholdToMinor } from './free-shipping';

export type CheckoutCharge = {
  shipping: number;
  discount: number;
  total: number;
  /** True when the threshold waived a non-zero delivery fee. */
  shippingWaived: boolean;
};

export function checkoutCharge({
  currency,
  subtotalMinor,
  baseShippingMinor,
  promo,
}: {
  currency: 'pln' | 'eur' | 'gbp';
  subtotalMinor: number;
  /** The published fee for the chosen method and destination (0 for gift cards). */
  baseShippingMinor: number;
  promo: PromoCode | null;
}): CheckoutCharge {
  let discount = promo ? computePromoDiscountMinor(promo, subtotalMinor, baseShippingMinor, currency) : 0;
  const shippingWaived =
    baseShippingMinor > 0 &&
    qualifiesForFreeShipping(subtotalMinor - discount, thresholdToMinor(freeShippingThreshold(currency)));
  const shipping = shippingWaived ? 0 : baseShippingMinor;
  if (shippingWaived && promo) discount = computePromoDiscountMinor(promo, subtotalMinor, 0, currency);
  return { shipping, discount, total: subtotalMinor - discount + shipping, shippingWaived };
}
