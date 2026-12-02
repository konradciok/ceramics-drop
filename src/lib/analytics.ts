import { CATEGORIES, registryProductById } from './products';
import {
  decodeGiftCardToken,
  formatGiftCardAmount,
  getGiftCardTier,
  isGiftCardToken,
  type GiftCardTierId,
} from './gift-cards';
import type { Product } from './types';
import type { CurrencyCode } from './format';
import { mirrorToClarity } from './clarity';

export const ANALYTICS_CURRENCY: CurrencyCode = 'PLN';
const BRAND = 'Anna Ciok Ceramics';

export type MetaStandardEvent =
  | 'ViewContent'
  | 'AddToCart'
  | 'InitiateCheckout'
  | 'Purchase'
  | 'FindLocation';

export type AnalyticsItem = {
  item_id: string;
  item_name: string;
  item_brand: string;
  item_category: string;
  item_variant: string;
  price: number;
  quantity: 1;
  index?: number;
  item_list_id?: string;
  item_list_name?: string;
  /** GA4-standard per-item discount (major units) — set only when a promo allocated one. */
  discount?: number;
};

export type EcommercePayload = {
  currency: CurrencyCode;
  value: number;
  items: AnalyticsItem[];
  transaction_id?: string;
  shipping?: number;
  /** GA4-standard ecommerce parameter — the applied promo code, when present. */
  coupon?: string;
};

export type MetaContent = { id: string; quantity: 1; item_price: number };

export type MetaPayload = {
  event_name: MetaStandardEvent;
  content_ids: string[];
  content_type: 'product';
  contents: MetaContent[];
  currency: CurrencyCode;
  value: number;
  num_items: number;
  event_id: string;
  order_id?: string;
};

export type DataLayerEvent = {
  event: string;
  event_id?: string;
  ecommerce?: EcommercePayload;
  meta?: MetaPayload;
  app_version?: string;
  app_git_sha?: string;
  [key: string]: unknown;
};

/**
 * GTM payload reset, pushed right before an event that carries `ecommerce`
 * and/or `meta`: clears the persisted object so the next event's arrays are
 * not merged index-by-index into the previous event's (see pushDataLayer).
 */
export type DataLayerPayloadClear = { ecommerce?: null; meta?: null };

export type DataLayerEntry =
  | DataLayerEvent
  | MarketDirectionsEvent
  | DataLayerPayloadClear;

type EventOptions = {
  eventId?: string;
  currency?: CurrencyCode;
  itemPrices?: number[];
  /** GA4 item list the piece was added from (e.g. `cart_addons`); item-level. */
  itemListId?: string;
  itemListName?: string;
};

type CheckoutOptions = EventOptions & {
  shippingCost: number;
  shippingMethod: string;
  userData?: { em?: string };
  /** Applied promo code — rendered verbatim as the GA4-standard ecommerce.coupon param. */
  coupon?: string;
  /** Discount in MINOR units (server's own unit) — converted to major units inside the builder. */
  discountMinor?: number;
};

type PurchaseOptions = CheckoutOptions & {
  orderNo: string;
};

declare global {
  interface Window {
    dataLayer?: DataLayerEntry[];
  }
}

const DEBUG_STORAGE_KEY = 'acc_analytics_debug';

export function toAnalyticsItem(
  product: Product,
  details: { index?: number; itemListId?: string; itemListName?: string; priceOverride?: number } = {},
): AnalyticsItem {
  const category = CATEGORIES[product.category];
  const singularLabel =
    category.singularKey.charAt(0).toUpperCase() + category.singularKey.slice(1);
  return {
    item_id: product.id,
    item_name: `${singularLabel} Nº ${product.num}`,
    item_brand: BRAND,
    item_category: product.category,
    item_variant: `Nº ${product.num}`,
    price: details.priceOverride ?? product.price,
    quantity: 1,
    ...(details.index !== undefined ? { index: details.index } : {}),
    ...(details.itemListId ? { item_list_id: details.itemListId } : {}),
    ...(details.itemListName ? { item_list_name: details.itemListName } : {}),
  };
}

/**
 * Resolve a cart id — a bare ceramic id (`k01`) or a gift-card token — to an
 * AnalyticsItem, or null if unresolvable (including a retired `print:` token).
 */
export function analyticsItemForId(id: string, priceOverride?: number): AnalyticsItem | null {
  if (isGiftCardToken(id)) {
    const dec = decodeGiftCardToken(id);
    if (!dec) return null;
    const tier = getGiftCardTier(dec.tierId);
    if (!tier) return null;
    // A gift-card tier has no single catalogue price (it's per-currency) —
    // without the caller-supplied price a 0 would silently understate
    // cart/purchase values, so drop the item.
    if (priceOverride === undefined) return null;
    // Neutral PLN label for id-resolution paths (return-page purchase, cart
    // pruning) that don't carry the live currency.
    return giftCardAnalyticsItem({ tierId: tier.id, amountLabel: formatGiftCardAmount(tier, 'pln'), price: priceOverride });
  }
  const product = registryProductById(id);
  if (!product) return null;
  return toAnalyticsItem(product, { priceOverride });
}

/** Resolve a positional ids + prices pair to AnalyticsItems, dropping unresolvable ids. */
export function analyticsItemsForIds(ids: string[], itemPrices?: number[]): AnalyticsItem[] {
  return ids
    .map((id, i) => analyticsItemForId(id, itemPrices?.[i]))
    .filter((it): it is AnalyticsItem => it !== null);
}

export function buildAddToCartEvent(
  product: Product,
  options: EventOptions = {},
): DataLayerEvent {
  const eventId = options.eventId ?? createEventId('add_to_cart', product.id);
  const currency = options.currency ?? ANALYTICS_CURRENCY;
  const item = toAnalyticsItem(product, {
    priceOverride: options.itemPrices?.[0],
    itemListId: options.itemListId,
    itemListName: options.itemListName,
  });
  return withMeta(
    {
      event: 'add_to_cart',
      event_id: eventId,
      ecommerce: ecommerce([item], currency),
    },
    'AddToCart',
    eventId,
  );
}

export type GiftCardItemInput = { tierId: GiftCardTierId; amountLabel: string; price: number };

/** One canonical AnalyticsItem shape for a gift-card tier (item_id = tier id,
 *  so Meta content_ids / GA4 item_id are stable across currencies). Exported
 *  so callers building a begin_checkout payload (GiftCardConfigurator) reuse
 *  the exact same item shape as add_to_cart/view_item below. */
export function giftCardAnalyticsItem(gc: GiftCardItemInput): AnalyticsItem {
  return {
    item_id: gc.tierId,
    item_name: `Gift Card ${gc.amountLabel}`,
    item_brand: BRAND,
    item_category: 'gift-card',
    item_variant: gc.amountLabel,
    price: gc.price,
    quantity: 1,
  };
}

/**
 * add_to_cart for a gift-card tier. Gift cards aren't `Product`s and have no
 * single catalogue price (it's per-currency), so the caller
 * resolves the price/label first and passes them in.
 */
export function buildGiftCardAddToCartEvent(
  gc: GiftCardItemInput,
  options: EventOptions = {},
): DataLayerEvent {
  const eventId = options.eventId ?? createEventId('add_to_cart', gc.tierId);
  const currency = options.currency ?? ANALYTICS_CURRENCY;
  return withMeta(
    {
      event: 'add_to_cart',
      event_id: eventId,
      ecommerce: ecommerce([giftCardAnalyticsItem(gc)], currency),
    },
    'AddToCart',
    eventId,
  );
}

/** view_item for the gift-card PDP — GA4 + Meta ViewContent. */
export function buildGiftCardViewItemEvent(
  gc: GiftCardItemInput,
  options: EventOptions = {},
): DataLayerEvent {
  const eventId = options.eventId ?? createEventId('view_item', gc.tierId);
  const currency = options.currency ?? ANALYTICS_CURRENCY;
  return withMeta(
    {
      event: 'view_item',
      event_id: eventId,
      ecommerce: ecommerce([giftCardAnalyticsItem(gc)], currency),
    },
    'ViewContent',
    eventId,
  );
}

export function buildRemoveFromCartEvent(
  product: Product,
  options: EventOptions = {},
): DataLayerEvent {
  const eventId = options.eventId ?? createEventId('remove_from_cart', product.id);
  const currency = options.currency ?? ANALYTICS_CURRENCY;
  const item = toAnalyticsItem(product, {
    priceOverride: options.itemPrices?.[0],
    itemListId: options.itemListId,
    itemListName: options.itemListName,
  });
  return {
    event: 'remove_from_cart',
    event_id: eventId,
    ecommerce: ecommerce([item], currency),
  };
}

export function buildViewItemEvent(
  product: Product,
  details: { index?: number; itemListId?: string; itemListName?: string; eventId?: string; currency?: CurrencyCode; priceOverride?: number } = {},
): DataLayerEvent {
  const eventId = details.eventId ?? createEventId('view_item', product.id);
  const item = toAnalyticsItem(product, details);
  return withMeta(
    {
      event: 'view_item',
      event_id: eventId,
      ecommerce: ecommerce([item], details.currency),
    },
    'ViewContent',
    eventId,
  );
}

export function buildViewItemListEvent(
  products: Product[],
  details: { itemListId: string; itemListName: string; eventId?: string; currency?: CurrencyCode; itemPrices?: number[] },
): DataLayerEvent {
  const items = products.map((product, index) =>
    toAnalyticsItem(product, {
      index,
      itemListId: details.itemListId,
      itemListName: details.itemListName,
      priceOverride: details.itemPrices?.[index],
    }),
  );
  return {
    event: 'view_item_list',
    event_id: details.eventId ?? createEventId('view_item_list', details.itemListId),
    ecommerce: ecommerce(items, details.currency),
  };
}

export function buildSelectItemEvent(
  product: Product,
  details: { index?: number; itemListId?: string; itemListName?: string; eventId?: string; currency?: CurrencyCode; priceOverride?: number } = {},
): DataLayerEvent {
  return {
    event: 'select_item',
    event_id: details.eventId ?? createEventId('select_item', product.id),
    ecommerce: ecommerce([toAnalyticsItem(product, details)], details.currency),
  };
}

/** view_cart from pre-resolved AnalyticsItems (ceramics + gift cards). */
export function buildViewCartEventFromItems(
  items: AnalyticsItem[],
  options: { currency?: CurrencyCode; eventId?: string } = {},
): DataLayerEvent {
  const currency = options.currency ?? ANALYTICS_CURRENCY;
  return {
    event: 'view_cart',
    event_id: options.eventId ?? createEventId('view_cart', items.map((i) => i.item_id).join('-')),
    ecommerce: ecommerce(items, currency),
  };
}

/** begin_checkout from pre-resolved AnalyticsItems (ceramics + gift cards). */
export function buildBeginCheckoutEventFromItems(
  items: AnalyticsItem[],
  options: CheckoutOptions,
): DataLayerEvent {
  const eventId =
    options.eventId ?? createEventId('begin_checkout', items.map((i) => i.item_id).join('-'));
  const currency = options.currency ?? ANALYTICS_CURRENCY;
  // No-discount path stays the EXACT expression used before promo codes existed
  // (byte-identical regression) — allocateItemDiscounts returns `items`
  // unchanged when there's nothing to allocate.
  const discountedItems = allocateItemDiscounts(items, options.discountMinor ?? 0);
  const subtotal = sumItems(discountedItems);
  const orderTotal = subtotal + options.shippingCost;
  return withMeta(
    {
      event: 'begin_checkout',
      event_id: eventId,
      shipping_tier: options.shippingMethod,
      checkout_total: orderTotal,
      ...(options.userData ? { user_data: options.userData } : {}),
      ecommerce: {
        ...ecommerce(discountedItems, currency),
        value: subtotal,
        ...(options.coupon ? { coupon: options.coupon } : {}),
      },
    },
    'InitiateCheckout',
    eventId,
    orderTotal,
  );
}

/** purchase from pre-resolved AnalyticsItems (ceramics + gift cards). */
export function buildPurchaseEventFromItems(
  items: AnalyticsItem[],
  options: PurchaseOptions,
): DataLayerEvent {
  // Deterministic id (no random suffix): a purchase is a single conversion, so
  // the browser event_id must be reproducible server-side from the orderNo —
  // that shared id is what lets a Meta CAPI / GA4 Measurement Protocol replay
  // from the Stripe webhook deduplicate against this browser event. The client
  // already fires at most once per payment intent (acc_purchase_pi: guard in
  // checkout-analytics.ts), so collision-resistance here is unnecessary.
  const eventId = options.eventId ?? `purchase-${options.orderNo}`;
  const currency = options.currency ?? ANALYTICS_CURRENCY;
  // Same byte-identical-when-no-discount rule as begin_checkout above.
  const discountedItems = allocateItemDiscounts(items, options.discountMinor ?? 0);
  const subtotal = sumItems(discountedItems);
  const orderTotal = subtotal + options.shippingCost;
  return withMeta(
    {
      event: 'purchase',
      event_id: eventId,
      shipping_tier: options.shippingMethod,
      order_total: orderTotal,
      ...(options.userData ? { user_data: options.userData } : {}),
      ecommerce: {
        ...ecommerce(discountedItems, currency),
        value: subtotal,
        ...(options.coupon ? { coupon: options.coupon } : {}),
        transaction_id: options.orderNo,
        shipping: options.shippingCost,
      },
    },
    'Purchase',
    eventId,
    orderTotal,
    options.orderNo,
  );
}

export function buildEngagementEvent(
  engagementType: string,
  properties: Record<string, unknown> = {},
): DataLayerEvent {
  return {
    event: 'site_engagement',
    event_id: createEventId('site_engagement', engagementType),
    engagement_type: engagementType,
    ...properties,
  };
}

/** Dedicated conversion event: a Meta signal with no product/value payload. */
export type MarketDirectionsEvent = {
  event: 'market_get_directions';
  event_id: string;
  placement?: string;
  page_path: string;
  locale?: string;
  meta: { event_name: 'FindLocation'; event_id: string };
};

/**
 * El Médano landing page "Get directions" click — the campaign conversion.
 * Own dataLayer event (not `site_engagement`) carrying a `meta` signal so GTM's
 * Meta standard-events tag sends it as `FindLocation`; GA4 receives it by name.
 */
export function buildMarketDirectionsEvent(details: {
  placement?: string;
  pagePath: string;
  locale?: string;
}): MarketDirectionsEvent {
  const eventId = createEventId('market_get_directions', details.placement ?? 'directions');
  return {
    event: 'market_get_directions',
    event_id: eventId,
    placement: details.placement,
    page_path: redactSensitiveUrl(details.pagePath),
    locale: details.locale,
    meta: { event_name: 'FindLocation', event_id: eventId },
  };
}

export type AuthMethod = 'google' | 'apple';

/**
 * login / sign_up dataLayer events. `method` is the OAuth provider and is
 * forwarded to GA4. `user_id` is the opaque Supabase user id (a random UUID,
 * not PII); GTM does NOT forward it — GA4 User-ID is a Google tag config field
 * and needs the signed-in id before GTM initialises on every load, which this
 * once-after-OAuth event can't provide (follow-up). No ecommerce/meta payload.
 */
export function buildLoginEvent(method: AuthMethod, userId: string): DataLayerEvent {
  return { event: 'login', event_id: createEventId('login', userId), method, user_id: userId };
}

export function buildSignUpEvent(method: AuthMethod, userId: string): DataLayerEvent {
  return { event: 'sign_up', event_id: createEventId('sign_up', userId), method, user_id: userId };
}

/** Query params that carry a capability token / secret and must never reach the
 *  dataLayer (and thus GA4 / Meta). `order` is the return capability token used by
 *  /zwrot?order=<uuid> → POST /api/returns. `payment_intent` /
 *  `payment_intent_client_secret` are appended by Stripe to the /koszyk/return URL
 *  and must not be logged or exposed to third parties. `sale` is the single-use
 *  private-sale re-offer token (/koszyk?sale=<token>). `preview` is the admin
 *  CMS draft-preview token minted for unpublished product notes. */
const SENSITIVE_QUERY_PARAMS = [
  'order',
  'payment_intent',
  'payment_intent_client_secret',
  'sale',
  'preview',
];

/** Redact sensitive query params from an absolute or path-only URL before it is
 *  pushed to analytics. Returns the input unchanged if it has no sensitive param
 *  or can't be parsed. */
export function redactSensitiveUrl(value: string): string {
  try {
    const hasOrigin = /^[a-z]+:\/\//i.test(value);
    const url = new URL(value, 'https://redacted.local');
    let changed = false;
    for (const key of SENSITIVE_QUERY_PARAMS) {
      if (url.searchParams.has(key)) {
        url.searchParams.set(key, 'redacted');
        changed = true;
      }
    }
    if (!changed) return value;
    return hasOrigin ? url.toString() : `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return value;
  }
}

export function buildPageViewEvent(details: {
  pageLocation: string;
  pagePath: string;
  pageTitle?: string;
  locale?: string;
}): DataLayerEvent {
  const pagePath = redactSensitiveUrl(details.pagePath);
  return {
    event: 'page_view',
    event_id: createEventId('page_view', pagePath),
    page_location: redactSensitiveUrl(details.pageLocation),
    page_path: pagePath,
    page_title: details.pageTitle,
    locale: details.locale,
  };
}

/**
 * The flat params GTM's GA4 event tag forwards (`GA4_EVENT_PARAMS` in
 * scripts/gtm-api.mjs) that belong to one event: pushDataLayer clears the ones
 * an event does not carry. The rest of that list is deliberately sticky —
 * `app_version`/`app_git_sha` are stamped on every push, and
 * PAGE_SCOPED_PARAMS are set by each route's page_view and should describe
 * the page every later event on it happened on. A unit test keeps the two
 * lists together in step with the GTM script.
 */
export const GA4_EVENT_SCOPED_PARAMS = [
  'engagement_type', 'reason', 'status', 'method', 'page',
  'from_locale', 'to_locale', 'filter_status', 'topic', 'locker_name',
  'item_id', 'item_category', 'placement', 'fields',
  'shipping_tier', 'checkout_total', 'sold_count', 'engagement_seconds',
] as const;

/** GA4 params set per page (page_view), kept for that page's later events. */
export const PAGE_SCOPED_PARAMS = ['page_path', 'page_title', 'locale'] as const;

export function pushDataLayer(event: DataLayerEvent | MarketDirectionsEvent): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer ?? [];
  // GTM's data model merges every push recursively, arrays included and index
  // by index: pushing `[D]` over a persisted `[A, B, C]` leaves `[D, B, C]`.
  // So reset both payload objects before an event that carries them —
  // `ecommerce` so a prior view_item_list does not leak items into
  // purchase / checkout / cart events, and `meta` so a shorter
  // content_ids / contents list (a ViewContent after a 3-piece
  // InitiateCheckout, or a payload-less FindLocation) does not inherit the
  // tail of the previous Meta event in the shared Meta tag.
  const reset: DataLayerPayloadClear = {};
  if ('ecommerce' in event && event.ecommerce) reset.ecommerce = null;
  if (event.meta) reset.meta = null;
  if (Object.keys(reset).length > 0) window.dataLayer.push(reset);
  // GTM's model also keeps flat keys between pushes, and the GA4 event tag
  // reads its params through dataLayer variables: a key one event set (a
  // checkout_error `reason`, a locker_name, a validation `fields` list) would
  // otherwise ride along on every later event that does not set it. So each
  // push clears the forwarded params it does not carry (undefined, which GTM
  // stores and the GA4 tag then omits).
  const cleared = Object.fromEntries(
    GA4_EVENT_SCOPED_PARAMS.filter((key) => !(key in event)).map((key) => [key, undefined]),
  );
  // Stamped on every event so GA4 rows are attributable to the deploy that sent
  // them — same NEXT_PUBLIC_APP_VERSION/NEXT_PUBLIC_GIT_SHA the Sentry release and
  // admin badge already use (next.config.ts).
  const payload = {
    ...cleared,
    ...event,
    app_version: process.env.NEXT_PUBLIC_APP_VERSION,
    app_git_sha: process.env.NEXT_PUBLIC_GIT_SHA,
  };
  window.dataLayer.push(payload);
  mirrorDebugEvent(payload);
  // Funnel steps reach Clarity by name only (allowlist, never the payload);
  // a no-op until the consent-gated GTM tag has created window.clarity.
  mirrorToClarity(payload);
}

function mirrorDebugEvent(event: {
  event: string;
  engagement_type?: unknown;
  ecommerce?: unknown;
  meta?: unknown;
}): void {
  if (!isDebugHost()) return;

  try {
    const current = JSON.parse(window.sessionStorage.getItem(DEBUG_STORAGE_KEY) ?? '[]') as unknown;
    const events = Array.isArray(current) ? current : [];
    events.push({
      event: event.event,
      engagement_type: event.engagement_type,
      ecommerce: Boolean(event.ecommerce),
      meta: Boolean(event.meta),
    });
    window.sessionStorage.setItem(DEBUG_STORAGE_KEY, JSON.stringify(events.slice(-50)));
    window.document.documentElement.dataset.accAnalyticsDebug = events
      .slice(-20)
      .map((entry) =>
        typeof entry === 'object' && entry !== null && 'event' in entry
          ? `${String(entry.event)}:${String(
              'engagement_type' in entry ? entry.engagement_type ?? '' : '',
            )}`
          : 'unknown:',
      )
      .join('|');
  } catch {
    // Analytics must never break the storefront if browser storage is unavailable.
  }
}

function isDebugHost(): boolean {
  return (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    process.env.NODE_ENV !== 'production'
  );
}

function ecommerce(items: AnalyticsItem[], currency: CurrencyCode = ANALYTICS_CURRENCY): EcommercePayload {
  return {
    currency,
    value: sumItems(items),
    items,
  };
}

function withMeta(
  event: DataLayerEvent,
  eventName: MetaStandardEvent,
  eventId: string,
  metaValue = event.ecommerce?.value ?? 0,
  orderId?: string,
): DataLayerEvent {
  const items = event.ecommerce?.items ?? [];
  return {
    ...event,
    meta: {
      event_name: eventName,
      content_ids: items.map((item) => item.item_id),
      content_type: 'product',
      contents: items.map((item) => ({ id: item.item_id, quantity: 1 as const, item_price: item.price })),
      currency: event.ecommerce?.currency ?? ANALYTICS_CURRENCY,
      value: metaValue,
      num_items: items.length,
      event_id: eventId,
      ...(orderId ? { order_id: orderId } : {}),
    },
  };
}

function sumItems(items: AnalyticsItem[]): number {
  return Number(items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2));
}

/**
 * Allocates an order-level merchandise discount (minor units) across items
 * proportional to price, so per-item GA4/Meta revenue sums to the discounted
 * order value instead of only the top-level `value` reflecting it. Quantity
 * is always 1 in this catalogue (unique ceramics, gift cards), so "per item"
 * is exact. Minor-unit (integer) largest-remainder allocation keeps the sum
 * of allocated discounts exactly equal to `discountMinor` — no float drift.
 * Returns `items` unchanged (no `discount` field added) when there's nothing
 * to allocate, preserving the byte-identical-when-no-discount contract.
 */
export function allocateItemDiscounts<T extends { price: number }>(
  items: T[],
  discountMinor: number,
): Array<T & { discount?: number }> {
  if (!discountMinor || discountMinor <= 0 || items.length === 0) return items;
  const pricesMinor = items.map((item) => Math.round(item.price * 100));
  const totalMinor = pricesMinor.reduce((sum, p) => sum + p, 0);
  if (totalMinor <= 0) return items;

  const shares = pricesMinor.map((p) => (p * discountMinor) / totalMinor);
  const allocatedMinor = shares.map((s) => Math.floor(s));
  let remainder = discountMinor - allocatedMinor.reduce((sum, a) => sum + a, 0);
  const byRemainderDesc = shares
    .map((s, i) => ({ i, frac: s - allocatedMinor[i] }))
    .sort((a, b) => b.frac - a.frac);
  for (const { i } of byRemainderDesc) {
    if (remainder <= 0) break;
    allocatedMinor[i] += 1;
    remainder -= 1;
  }

  return items.map((item, i) => ({
    ...item,
    price: Number((item.price - allocatedMinor[i] / 100).toFixed(2)),
    discount: Number((allocatedMinor[i] / 100).toFixed(2)),
  }));
}

function createEventId(eventName: string, seed: string): string {
  const suffix =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${eventName}-${seed}-${suffix}`;
}
