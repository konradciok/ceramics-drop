/**
 * Cart add-ons — "add to the same parcel" (plan B5,
 * docs/plans/2026-11-27-benchmark-aov-plan.md). Delivery is one fee per
 * parcel, so the cart offers a few small pieces next to the delivery form.
 *
 * Pure: the cart page picks the candidates on the server
 * (`cartAddOnCandidates`), the cart island picks what to show from them on
 * every render (`pickCartAddOns`), and `cartAddOnsAllowed` decides whether the
 * strip may appear at all.
 */
import { isGiftCardToken } from './gift-cards';
import { MAX_CERAMIC_PIECES_PER_ORDER } from './cart-limits';
import { priceOfCurrency } from './pricing';
import type { CategorySlug, Product } from './types';

/** Most cards the strip shows. */
export const CART_ADDONS_MAX = 3;

/** Candidates the server sends per (family, distinct price). */
export const CART_ADDON_CANDIDATES_PER_FAMILY = 3;

/** GA4 item list id/name for add-ons (view_item_list, add_to_cart). */
export const CART_ADDONS_LIST_ID = 'cart_addons';

/**
 * Server side: up to `perPrice` available pieces per (family, distinct price),
 * in catalogue order. Per price rather than per family, so a dearer piece that
 * would close a free-shipping gap (B6) is still a candidate; up to 3 rather
 * than 1, so a sibling at the same price is still there when the first one is
 * already in the cart or has just sold.
 *
 * "Price" is the effective PLN, EUR and GBP price together: in db mode a
 * piece may carry its own EUR/GBP override, so two pieces equal in PLN can
 * still differ in the visitor's display currency, and the cheaper one there
 * must not be cut.
 */
export function cartAddOnCandidates(
  available: readonly Product[],
  perPrice: number = CART_ADDON_CANDIDATES_PER_FAMILY,
): Product[] {
  const taken = new Map<string, number>();
  const out: Product[] = [];
  for (const p of available) {
    const key = [p.category, priceOfCurrency(p, 'pln'), priceOfCurrency(p, 'eur'), priceOfCurrency(p, 'gbp')].join('|');
    const n = taken.get(key) ?? 0;
    if (n >= perPrice) continue;
    taken.set(key, n + 1);
    out.push(p);
  }
  return out;
}

export type PickCartAddOnsOptions = {
  /** Every id in the cart store. */
  cartIds: ReadonlySet<string>;
  /**
   * Families of the ceramic lines in the cart — from the resolved cart lines,
   * not from `candidates`, so a family whose pieces are all outside the
   * candidate list still counts as "already in the cart".
   */
  cartFamilies: ReadonlySet<CategorySlug>;
  /** Fresh inventory: only these ids may be shown. */
  availableIds: ReadonlySet<string>;
  /** Price in the display currency (`priceOfCurrency`). */
  priceOf: (p: Product) => number;
  /** B6: amount still missing to the free-shipping threshold. <= 0 or absent: no threshold. */
  remaining?: number;
  max?: number;
};

/**
 * Client side: which candidates to show, at most one per family.
 *
 * Without a threshold: families not yet in the cart first, then cheapest
 * first (small pieces are the easiest "yes" next to a parcel fee), ties in
 * catalogue order.
 *
 * With a threshold (`remaining > 0`): pieces that close the gap first,
 * cheapest of those first; then the rest, dearest first (closest to closing
 * it). Families not yet in the cart, then catalogue order, break ties.
 */
export function pickCartAddOns(
  candidates: readonly Product[],
  opts: PickCartAddOnsOptions,
): Product[] {
  const max = opts.max ?? CART_ADDONS_MAX;
  if (max <= 0) return [];
  const remaining =
    opts.remaining !== undefined && Number.isFinite(opts.remaining) && opts.remaining > 0
      ? opts.remaining
      : null;

  const ranked = candidates
    .map((p, index) => ({
      p,
      index,
      price: opts.priceOf(p),
      familyInCart: opts.cartFamilies.has(p.category) ? 1 : 0,
    }))
    .filter(({ p }) => !opts.cartIds.has(p.id) && opts.availableIds.has(p.id));

  ranked.sort((a, b) => {
    if (remaining !== null) {
      const qa = a.price >= remaining ? 0 : 1;
      const qb = b.price >= remaining ? 0 : 1;
      if (qa !== qb) return qa - qb;
      if (a.price !== b.price) return qa === 0 ? a.price - b.price : b.price - a.price;
      if (a.familyInCart !== b.familyInCart) return a.familyInCart - b.familyInCart;
    } else {
      if (a.familyInCart !== b.familyInCart) return a.familyInCart - b.familyInCart;
      if (a.price !== b.price) return a.price - b.price;
    }
    return a.index - b.index;
  });

  const families = new Set<CategorySlug>();
  const out: Product[] = [];
  for (const { p } of ranked) {
    if (families.has(p.category)) continue;
    families.add(p.category);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Whether the cart may offer add-ons at all, from the store ids alone.
 * Never with a gift card in the cart (an exclusive checkout track —
 * `validateCart` answers `mixed_cart`), never in an empty cart, and never at
 * the per-order piece cap (`validateCart` answers `too_many`). The caller
 * separately hides the strip while the cart is locked (private sale,
 * PaymentIntent created, submitting, editing delivery).
 */
export function cartAddOnsAllowed(cartIds: readonly string[]): boolean {
  if (cartIds.length === 0) return false;
  if (cartIds.some(isGiftCardToken)) return false;
  return cartIds.length < MAX_CERAMIC_PIECES_PER_ORDER;
}
