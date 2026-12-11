/* PLN, EUR, GBP prices with helpers. Currency is chosen per request from the
 * `currency_pref` cookie (see currency.ts), not from the locale: `pl` → PLN,
 * everyone else defaults to EUR and can switch to GBP. */
import type { CategorySlug } from './types';
import type { Currency } from './currency';

export const PRICE_PLN: Record<CategorySlug, number> = {
  kubki: 95,
  wazony: 239,
  'wazony-srednie': 289,
  'wazony-duze': 379,
  talerzyki: 69,
  'talerze-srednie': 119,
  'talerze-duze': 160,
  'duze-michy': 345,
  'miski-falowane': 195,
  'talerze-owalne': 160,
  'talerze-male': 85,
};

/** Delivery methods — InPost is the sole carrier; `odbior` is free Tenerife studio pickup. */
export type DeliveryMethod = 'paczkomat' | 'kurier' | 'odbior';

/**
 * Whether customers can choose studio pickup (`odbior`). Off since 2026-11-24:
 * the cart and PDPs hide it, the storefront copy stops promising it, and
 * validateDelivery refuses it (`invalid_method`). `odbior` stays a valid
 * DeliveryMethod for historical orders, the admin and the gift-card checkout
 * (which uses it as its no-delivery sentinel). Flip to true to bring it back.
 */
export const STUDIO_PICKUP_ENABLED = false;

/**
 * Whether customers can choose InPost courier delivery (`kurier`). Off since
 * 2026-11-24: the ceramics now ship from mainland Spain, and InPost España
 * delivers to Poland only to lockers/points (owner decision: lockers only —
 * docs/plans/2026-11-24-inpost-international-shipping-plan.md). The cart and
 * PDPs hide it and validateDelivery refuses it (`invalid_method`); `kurier`
 * stays a DeliveryMethod for historical orders and the admin.
 */
export const COURIER_ENABLED = false;

/** The delivery methods a customer can pick at checkout. */
export const CHECKOUT_DELIVERY_METHODS: readonly DeliveryMethod[] = [
  'paczkomat',
  ...(COURIER_ENABLED ? (['kurier'] as const) : []),
  ...(STUDIO_PICKUP_ENABLED ? (['odbior'] as const) : []),
];

/**
 * Customer-facing delivery price (zloty) per method. Placeholder figures —
 * confirm against the studio's InPost rates before launch.
 *
 * NEVER DELETE. As of the CmsApi /v1/shipping-rates cutover
 * (supabase/migrations/20260917150000_cms_api_shipping_rates.sql) this map and
 * its EUR/GBP siblings below are ALSO the seed of the `domestic` resource's
 * published revision 1 — src/server/cms-api/shipping-rates-mapping.test.ts
 * parses that migration and fails CI if the two ever disagree — and, collected
 * into DEFAULT_DOMESTIC_SHIPPING below, they remain the outage/code-mode
 * fallback src/lib/shipping-rates/last-known-good.ts degrades to. Same role
 * DEFAULT_PRINT_PRICING plays for print pricing.
 */
export const SHIPPING_PLN: Record<DeliveryMethod, number> = {
  paczkomat: 20,
  kurier: 30,
  odbior: 0,
};

/** Major currency units → minor units. PLN/EUR/GBP are all 100-minor-unit
 * currencies, so grosze/euro-cents/pence are all `Math.round(units × 100)`. */
export function toMinor(units: number): number {
  return Math.round(units * 100);
}

/** Shipping cost (grosze) for the chosen delivery method. */
export function shippingGrosze(method: DeliveryMethod): number {
  return toMinor(SHIPPING_PLN[method]);
}

/** Sum item amounts (grosze) plus shipping for the chosen method. */
export function orderAmountGrosze(itemGrosze: number[], method: DeliveryMethod): number {
  const items = itemGrosze.reduce((s, g) => s + g, 0);
  return items + shippingGrosze(method);
}

/**
 * Fixed EUR prices per category (whole euros). Approximate rate: 1 EUR ≈ 4.20 PLN (June 2026).
 * Review with the artisan whenever PLN prices change significantly.
 */
export const PRICE_EUR: Record<CategorySlug, number> = {
  kubki: 25,
  wazony: 58,
  'wazony-srednie': 68,
  'wazony-duze': 88,
  talerzyki: 18,
  'talerze-srednie': 28,
  'talerze-duze': 38,
  'duze-michy': 88,
  'miski-falowane': 48,
  'talerze-owalne': 38,
  'talerze-male': 20,
};

/* Paczkomat (20 zł ≈ 4.76 €) rounds to 5 €.
 * Kurier (30 zł ≈ 7.14 €) is set to 10 € — deliberate round-number buffer. */
export const SHIPPING_EUR: Record<DeliveryMethod, number> = {
  paczkomat: 5,
  kurier: 10,
  odbior: 0,
};

/**
 * Fixed GBP prices per category (whole pounds). Approximate rate: 1 GBP ≈ 1.18 EUR (June 2026).
 * Review with the artisan whenever EUR prices change significantly.
 */
export const PRICE_GBP: Record<CategorySlug, number> = {
  kubki: 22,
  wazony: 50,
  'wazony-srednie': 58,
  'wazony-duze': 75,
  talerzyki: 15,
  'talerze-srednie': 24,
  'talerze-duze': 32,
  'duze-michy': 75,
  'miski-falowane': 42,
  'talerze-owalne': 32,
  'talerze-male': 17,
};

export const SHIPPING_GBP: Record<DeliveryMethod, number> = {
  paczkomat: 5,
  kurier: 12,
  odbior: 0,
};

/** Shipping cost in pence for the chosen delivery method. */
export function shippingGBPPence(method: DeliveryMethod): number {
  return toMinor(SHIPPING_GBP[method]);
}

/** Sum item amounts (pence) + shipping for the chosen method. */
export function orderAmountGBPPence(itemPence: number[], method: DeliveryMethod): number {
  return itemPence.reduce((s, p) => s + p, 0) + shippingGBPPence(method);
}

/**
 * Display price for a product in an explicit currency. PLN is always the
 * product's own `price` (products.price_pln has always been the live DB
 * source of truth in db mode). EUR/GBP prefer the product's own DB-backed
 * `priceEur`/`priceGbp` when set — the per-category PRICE_EUR/PRICE_GBP code
 * constant is now only a fallback for `code` mode or a registry row that
 * genuinely has no override yet, not the sole source it used to be.
 */
export function priceOfCurrency(
  product: { category: CategorySlug; price: number; priceEur?: number; priceGbp?: number },
  currency: Currency,
): number {
  switch (currency) {
    case 'pln':
      return product.price;
    case 'gbp':
      return positiveOverride(product.priceGbp) ?? PRICE_GBP[product.category];
    case 'eur':
    default:
      return positiveOverride(product.priceEur) ?? PRICE_EUR[product.category];
  }
}

/**
 * A per-product EUR/GBP override is honoured only when it is a positive
 * number. A 0/negative/NaN value (CO-03: a CMS unit slip or a NULL that
 * became 0) is treated exactly like a missing override — the category table
 * price applies — so a corrupt override can never put a 0 € / 0 £ piece in
 * front of checkout. (price_pln has its own fail-closed read guard in
 * src/lib/catalog/read-schemas.ts; EUR/GBP fall back instead of dropping the
 * row because a NULL override already falls back the same way.)
 */
function positiveOverride(value: number | undefined): number | undefined {
  return typeof value === 'number' && value > 0 ? value : undefined;
}

/**
 * Lowest price, in major units (zł / € / £), a ceramic may be saved or
 * published at — through the admin product editor and the CMS API alike.
 * No real piece is below it (cheapest category: 15 £), so anything lower is
 * a unit mix-up (CO-03: grosze vs złoty) rather than a price.
 */
export const MIN_CERAMIC_PRICE_MAJOR = 10;

/**
 * The three per-currency domestic price lists as one value — the shape
 * src/lib/shipping-rates/ reads from the DB and falls back to in code mode.
 * Each currency stays independently maintained (never FX-derived), exactly as
 * the three constants above always have been.
 */
export type DomesticShippingRates = Record<Currency, Record<DeliveryMethod, number>>;

export const DEFAULT_DOMESTIC_SHIPPING: DomesticShippingRates = {
  pln: SHIPPING_PLN,
  eur: SHIPPING_EUR,
  gbp: SHIPPING_GBP,
};

/**
 * Display shipping price (major units) for a delivery method in a display
 * currency. Unknown currencies hit the EUR default.
 *
 * `rates` overrides the code constants with the CMS-published table — checkout
 * passes src/lib/shipping-rates/get.ts's DB-backed one; every display surface
 * (PDP, cart) keeps the default.
 */
export function shippingOfCurrency(
  currency: Currency,
  method: DeliveryMethod,
  rates: DomesticShippingRates = DEFAULT_DOMESTIC_SHIPPING,
): number {
  switch (currency) {
    case 'pln':
      return rates.pln[method];
    case 'gbp':
      return rates.gbp[method];
    case 'eur':
    default:
      return rates.eur[method];
  }
}

/**
 * Locker/point price zone for shipping from mainland Spain (owner decision
 * 2026-12-11): `es` = Spain and Portugal, `west` = France, Benelux and Italy,
 * `eu` = the rest (Germany, Poland, Austria). `es` and `eu` keep their original
 * keys so published `lockers` revisions stay readable.
 */
export type ShippingZone = 'es' | 'west' | 'eu';

/** Locker price per zone and display currency — the `lockers` CMS resource's shape. */
export type LockerShippingRates = Record<ShippingZone, Record<Currency, number>>;

/**
 * NEVER DELETE. The three-zone `lockers` revision published by
 * supabase/migrations/20261211180000_lockers_three_zones.sql
 * (shipping-rates-mapping.test.ts parses it and fails CI if the two disagree)
 * and the outage / code-mode fallback src/lib/shipping-rates/last-known-good.ts
 * degrades to, exactly like DEFAULT_DOMESTIC_SHIPPING. Each currency is set
 * independently, never FX-derived.
 */
export const DEFAULT_LOCKER_SHIPPING: LockerShippingRates = {
  es: { pln: 26, eur: 6, gbp: 5 },
  west: { pln: 43, eur: 10, gbp: 9 },
  eu: { pln: 65, eur: 15, gbp: 13 },
};

/**
 * The per-method rate table a destination is charged from: the locker
 * (`paczkomat`) price comes from its zone in the `lockers` table; courier and
 * pickup keep the legacy `domestic` table (both are switched off at checkout).
 * Every surface that shows or charges a shipping price goes through this, so
 * the locker price can only come from one place.
 */
export function deliveryRatesForZone(
  domestic: DomesticShippingRates,
  lockers: LockerShippingRates,
  zone: ShippingZone,
): DomesticShippingRates {
  return {
    pln: { ...domestic.pln, paczkomat: lockers[zone].pln },
    eur: { ...domestic.eur, paczkomat: lockers[zone].eur },
    gbp: { ...domestic.gbp, paczkomat: lockers[zone].gbp },
  };
}

/** Shipping cost in euro-cents for the chosen delivery method. */
export function shippingEuroCents(method: DeliveryMethod): number {
  return toMinor(SHIPPING_EUR[method]);
}

/** Sum item amounts (euro-cents) + shipping for the chosen method. */
export function orderAmountEuroCents(itemCents: number[], method: DeliveryMethod): number {
  return itemCents.reduce((s, c) => s + c, 0) + shippingEuroCents(method);
}
