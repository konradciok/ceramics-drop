import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registryProductById } from './products';
import { GIFT_CARD_TIERS, formatGiftCardAmount } from './gift-cards';
import {
  ANALYTICS_CURRENCY,
  allocateItemDiscounts,
  analyticsItemForId,
  analyticsItemsForIds,
  buildAddToCartEvent,
  buildBeginCheckoutEventFromItems,
  buildEngagementEvent,
  buildMarketDirectionsEvent,
  buildGiftCardAddToCartEvent,
  buildGiftCardViewItemEvent,
  buildLoginEvent,
  buildPageViewEvent,
  buildPurchaseEventFromItems,
  buildRemoveFromCartEvent,
  buildSelectItemEvent,
  buildSignUpEvent,
  buildViewItemEvent,
  buildViewItemListEvent,
  GA4_EVENT_SCOPED_PARAMS,
  PAGE_SCOPED_PARAMS,
  pushDataLayer,
  redactSensitiveUrl,
  toAnalyticsItem,
} from './analytics';
import { resetClarityQueueForTests } from './clarity';

const product = (id: string) => {
  const found = registryProductById(id);
  if (!found) throw new Error(`Missing product fixture: ${id}`);
  return found;
};

afterEach(() => {
  resetClarityQueueForTests();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('redactSensitiveUrl', () => {
  it('redacts the order capability token from absolute and relative urls', () => {
    expect(redactSensitiveUrl('https://anna-ciok.studio/zwrot?order=abc-123')).toBe(
      'https://anna-ciok.studio/zwrot?order=redacted',
    );
    expect(redactSensitiveUrl('/zwrot?order=abc-123')).toBe('/zwrot?order=redacted');
  });
  it('redacts the Stripe payment_intent secret from the return url', () => {
    expect(
      redactSensitiveUrl(
        '/pl/koszyk/return?payment_intent=pi_123&payment_intent_client_secret=pi_123_secret_xyz&redirect_status=succeeded',
      ),
    ).toBe(
      '/pl/koszyk/return?payment_intent=redacted&payment_intent_client_secret=redacted&redirect_status=succeeded',
    );
  });
  it('redacts the private-sale token from absolute and relative urls', () => {
    expect(redactSensitiveUrl('https://anna-ciok.studio/koszyk?sale=abc-123')).toBe(
      'https://anna-ciok.studio/koszyk?sale=redacted',
    );
    expect(redactSensitiveUrl('/koszyk?sale=abc-123')).toBe('/koszyk?sale=redacted');
  });
  it('redacts the CMS draft-preview token from absolute and relative urls', () => {
    expect(
      redactSensitiveUrl('https://anna-ciok.studio/kubki/k01?preview=eyJhbGciOiJIUzI1NiJ9'),
    ).toBe('https://anna-ciok.studio/kubki/k01?preview=redacted');
    expect(redactSensitiveUrl('/kubki/k01?preview=eyJhbGciOiJIUzI1NiJ9')).toBe(
      '/kubki/k01?preview=redacted',
    );
  });
  it('leaves non-sensitive urls unchanged', () => {
    expect(redactSensitiveUrl('/pl/koszyk')).toBe('/pl/koszyk');
    expect(redactSensitiveUrl('https://anna-ciok.studio/pl')).toBe('https://anna-ciok.studio/pl');
  });
});

describe('buildPageViewEvent redaction', () => {
  it('strips the order token from page_location and page_path', () => {
    const e = buildPageViewEvent({
      pageLocation: 'https://anna-ciok.studio/zwrot?order=abc-123',
      pagePath: '/zwrot?order=abc-123',
    });
    expect(e.page_location).toBe('https://anna-ciok.studio/zwrot?order=redacted');
    expect(e.page_path).toBe('/zwrot?order=redacted');
    expect(JSON.stringify(e)).not.toContain('abc-123');
  });

  it('strips the sale token from page_location and page_path', () => {
    const e = buildPageViewEvent({
      pageLocation: 'https://anna-ciok.studio/koszyk?sale=abc-123',
      pagePath: '/koszyk?sale=abc-123',
    });
    expect(e.page_location).toBe('https://anna-ciok.studio/koszyk?sale=redacted');
    expect(e.page_path).toBe('/koszyk?sale=redacted');
    expect(JSON.stringify(e)).not.toContain('abc-123');
  });
});

describe('analytics ecommerce payloads', () => {
  it('maps one-of-a-kind products to GA4 item shape', () => {
    expect(toAnalyticsItem(product('k01'))).toEqual({
      item_id: 'k01',
      item_name: 'Mug Nº 01',
      item_brand: 'Anna Ciok Ceramics',
      item_category: 'kubki',
      item_variant: 'Nº 01',
      price: 95,
      quantity: 1,
    });
  });

  it('derives stable locale-independent item_name from singularKey for hyphenated categories', () => {
    // wazony-duze → singularKey 'bigvase'. d06 keeps its id but is now Nº 01.
    const bigvaseProduct = product('d06');
    expect(bigvaseProduct.category).toBe('wazony-duze');
    const bigvaseItem = toAnalyticsItem(bigvaseProduct);
    expect(bigvaseItem.item_name).toBe('Bigvase Nº 01');
    expect(bigvaseItem.item_category).toBe('wazony-duze');
    expect(bigvaseItem.item_variant).toBe('Nº 01');

    // miski-falowane → singularKey 'wavybowl'. w17 keeps its id, now Nº 10.
    const wavybowlProduct = product('w17');
    expect(wavybowlProduct.category).toBe('miski-falowane');
    const wavybowlItem = toAnalyticsItem(wavybowlProduct);
    expect(wavybowlItem.item_name).toBe('Wavybowl Nº 10');
    expect(wavybowlItem.item_category).toBe('miski-falowane');
    expect(wavybowlItem.item_variant).toBe('Nº 10');
  });

  it('item_category equals product.category directly (no round-trip indirection)', () => {
    // vase: singularKey 'vase', category 'wazony'
    const vaseItem = toAnalyticsItem(product('v01'));
    expect(vaseItem.item_category).toBe('wazony');
    expect(vaseItem.item_name).toBe('Vase Nº 01');

    // talerzyki: singularKey 'dish', category 'talerzyki'
    const dishItem = toAnalyticsItem(product('t01'));
    expect(dishItem.item_category).toBe('talerzyki');
    expect(dishItem.item_name).toBe('Dish Nº 01');
  });

  it('preserves item_id, price, quantity, and optional details fields', () => {
    const item = toAnalyticsItem(product('k01'), {
      index: 3,
      itemListId: 'collection-kubki',
      itemListName: 'Kubki',
    });
    expect(item.item_id).toBe('k01');
    expect(item.price).toBe(95);
    expect(item.quantity).toBe(1);
    expect(item.index).toBe(3);
    expect(item.item_list_id).toBe('collection-kubki');
    expect(item.item_list_name).toBe('Kubki');
  });

  it('builds add_to_cart with GA4 ecommerce data and Meta standard-event mapping', () => {
    const event = buildAddToCartEvent(product('k01'), { eventId: 'evt-atc-k01' });

    expect(event).toMatchObject({
      event: 'add_to_cart',
      event_id: 'evt-atc-k01',
      ecommerce: {
        currency: ANALYTICS_CURRENCY,
        value: 95,
        items: [toAnalyticsItem(product('k01'))],
      },
      meta: {
        event_name: 'AddToCart',
        content_ids: ['k01'],
        content_type: 'product',
        contents: [{ id: 'k01', quantity: 1, item_price: 95 }],
        currency: ANALYTICS_CURRENCY,
        value: 95,
        num_items: 1,
        event_id: 'evt-atc-k01',
      },
    });
  });

  it('carries an item list on add_to_cart / remove_from_cart only when given', () => {
    const listed = buildAddToCartEvent(product('k01'), { itemListId: 'cart_addons', itemListName: 'cart_addons' });
    expect(listed.ecommerce?.items[0]).toMatchObject({ item_list_id: 'cart_addons', item_list_name: 'cart_addons' });
    const removed = buildRemoveFromCartEvent(product('k01'), { itemListId: 'cart_addons', itemListName: 'cart_addons' });
    expect(removed.ecommerce?.items[0]).toMatchObject({ item_list_id: 'cart_addons' });
    const plain = buildAddToCartEvent(product('k01'));
    expect(plain.ecommerce?.items[0]).not.toHaveProperty('item_list_id');
    expect(plain.ecommerce?.items[0]).not.toHaveProperty('item_list_name');
  });

  it('includes a Meta contents[] array with per-item price/quantity', () => {
    const event = buildAddToCartEvent(product('k01'), { eventId: 'evt-atc-k01' });
    expect(event.meta?.contents).toEqual([{ id: 'k01', quantity: 1, item_price: 95 }]);
  });

  describe('allocateItemDiscounts', () => {
    it('returns items unchanged (no discount field) when there is nothing to allocate', () => {
      const items = [{ price: 95 }, { price: 239 }];
      expect(allocateItemDiscounts(items, 0)).toBe(items);
      expect(allocateItemDiscounts(items, -100)).toBe(items);
    });

    it('allocates proportionally in minor units, giving the rounding remainder to the largest fractional share', () => {
      const items = [{ price: 95 }, { price: 239 }];
      const allocated = allocateItemDiscounts(items, 3400);
      expect(allocated).toEqual([
        { price: 85.33, discount: 9.67 },
        { price: 214.67, discount: 24.33 },
      ]);
      // Allocated discounts always sum to exactly the requested minor-unit total.
      expect(Math.round((allocated[0].discount! + allocated[1].discount!) * 100)).toBe(3400);
    });

    it('allocates the full discount to a single item', () => {
      expect(allocateItemDiscounts([{ price: 90 }], 3000)).toEqual([{ price: 60, discount: 30 }]);
    });
  });

  it('default purchase event_id is deterministic from orderNo for browser/server dedup', () => {
    const items = [product('k01'), product('v01')].map((p) => toAnalyticsItem(p));
    const options = { orderNo: 'ACC-1234', shippingCost: 18, shippingMethod: 'kurier' };

    const event1 = buildPurchaseEventFromItems(items, options);
    const event2 = buildPurchaseEventFromItems(items, options);

    // Same orderNo must yield the SAME event_id: a server-side Meta CAPI / GA4
    // Measurement Protocol replay only knows the orderNo, so it must be able to
    // reconstruct this exact id to deduplicate against the browser event.
    expect(event1.event_id).toBe(event2.event_id);
    expect(event1.event_id).toBe('purchase-ACC-1234');

    // transaction_id stays the raw orderNo
    expect(event1.ecommerce?.transaction_id).toBe('ACC-1234');

    // meta.event_id (Meta's dedup key) mirrors event.event_id
    expect(event1.meta?.event_id).toBe(event1.event_id);
  });
});

describe('analytics engagement payloads', () => {
  it('keeps engagement events explicit and GTM-friendly', () => {
    expect(
      buildEngagementEvent('language_change', {
        from_locale: 'pl',
        to_locale: 'en',
      }),
    ).toMatchObject({
      event: 'site_engagement',
      engagement_type: 'language_change',
      from_locale: 'pl',
      to_locale: 'en',
    });
  });
});

describe('buildPageViewEvent', () => {
  it('includes a non-empty event_id so Meta PageView can deduplicate', () => {
    const event = buildPageViewEvent({
      pageLocation: 'https://example.com/en/kubki',
      pagePath: '/en/kubki',
      pageTitle: 'Mugs',
      locale: 'en',
    });

    expect(event.event).toBe('page_view');
    expect(typeof event.event_id).toBe('string');
    expect(event.event_id).not.toBe('');
  });
});

describe('pushDataLayer', () => {
  it('pushes to dataLayer and mirrors localhost events to the QA debug buffer', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION', '0.10.0');
    vi.stubEnv('NEXT_PUBLIC_GIT_SHA', '8ae90a5');
    const storage = new Map<string, string>();
    vi.stubGlobal('window', {
      dataLayer: [],
      document: {
        documentElement: {
          dataset: {},
        },
      },
      location: { hostname: 'localhost' },
      sessionStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
    });

    const event = buildEngagementEvent('language_change', { to_locale: 'en' });
    pushDataLayer(event);

    expect(window.dataLayer).toEqual([
      { ...event, app_version: '0.10.0', app_git_sha: '8ae90a5' },
    ]);
    expect(JSON.parse(storage.get('acc_analytics_debug') ?? '[]')).toEqual([
      {
        event: 'site_engagement',
        engagement_type: 'language_change',
        ecommerce: false,
        meta: false,
      },
    ]);
    expect(window.document.documentElement.dataset.accAnalyticsDebug).toBe(
      'site_engagement:language_change',
    );
  });

  it('clears ecommerce before events that carry ecommerce payloads', () => {
    vi.stubGlobal('window', {
      dataLayer: [],
      document: { documentElement: { dataset: {} } },
      location: { hostname: 'example.com' },
    });

    pushDataLayer(buildRemoveFromCartEvent(product('k01')));

    expect(window.dataLayer).toEqual([
      { ecommerce: null },
      expect.objectContaining({ event: 'remove_from_cart' }),
    ]);
  });

  it('clears ecommerce AND meta before events that carry a Meta payload', () => {
    vi.stubGlobal('window', {
      dataLayer: [],
      document: { documentElement: { dataset: {} } },
      location: { hostname: 'example.com' },
    });

    pushDataLayer(buildAddToCartEvent(product('k01')));

    expect(window.dataLayer).toEqual([
      { ecommerce: null, meta: null },
      expect.objectContaining({ event: 'add_to_cart' }),
    ]);
  });

  it('clears event-scoped GA4 params a push does not carry, but keeps the page-scoped ones', () => {
    vi.stubGlobal('window', {
      dataLayer: [],
      document: { documentElement: { dataset: {} } },
      location: { hostname: 'example.com' },
    });

    pushDataLayer(buildEngagementEvent('time_on_page', { page_path: '/koszyk', engagement_seconds: 30 }));
    pushDataLayer(buildEngagementEvent('checkout_error', { reason: 'sold_out', status: 409 }));
    pushDataLayer(buildEngagementEvent('parcel_locker_point_selected', { locker_name: 'WAW20A' }));

    const [, error, locker] = window.dataLayer as unknown as Array<Record<string, unknown>>;
    expect(error).toMatchObject({ reason: 'sold_out', status: 409 });
    // GTM v20 forwards engagement_seconds: the time_on_page's 30 must not ride
    // along on the next event.
    expect(Object.hasOwn(error, 'engagement_seconds') && error.engagement_seconds === undefined).toBe(true);
    // GTM's model would otherwise hand the checkout_error's reason/status to
    // the locker event: an explicit undefined overwrites them there.
    expect(Object.hasOwn(locker, 'reason') && locker.reason === undefined).toBe(true);
    expect(Object.hasOwn(locker, 'status') && locker.status === undefined).toBe(true);
    expect(locker.locker_name).toBe('WAW20A');
    // The page's own params stay for every later event on it.
    expect(Object.hasOwn(locker, 'page_path')).toBe(false);
  });

  it('keeps the cleared/sticky param lists in step with the GTM GA4 tag', () => {
    const script = readFileSync(new URL('../../scripts/gtm-api.mjs', import.meta.url), 'utf8');
    const list = /const GA4_EVENT_PARAMS = \[([\s\S]*?)\];/.exec(script)?.[1] ?? '';
    const forwarded = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
    const accounted = [...GA4_EVENT_SCOPED_PARAMS, ...PAGE_SCOPED_PARAMS, 'app_version', 'app_git_sha'].sort();
    expect(forwarded.length).toBeGreaterThan(0);
    expect(accounted).toEqual(forwarded);
  });

  it('clears a validation event\'s field list on the next push that has none', () => {
    vi.stubGlobal('window', {
      dataLayer: [],
      document: { documentElement: { dataset: {} } },
      location: { hostname: 'example.com' },
    });

    pushDataLayer(buildEngagementEvent('checkout_validation_error', { fields: 'email,point' }));
    pushDataLayer(buildEngagementEvent('checkout_error', { reason: 'checkout_failed' }));

    const [validation, error] = window.dataLayer as unknown as Array<Record<string, unknown>>;
    expect(validation.fields).toBe('email,point');
    // An explicit undefined (not an absent key) is what overwrites GTM's model.
    expect(Object.hasOwn(error, 'fields')).toBe(true);
    expect(error.fields).toBeUndefined();
  });

  it('mirrors only allowlisted funnel events to Clarity, by name and without payload', () => {
    const clarity = vi.fn();
    vi.stubGlobal('window', {
      dataLayer: [],
      document: { documentElement: { dataset: {} }, cookie: 'ciok_consent=granted' },
      location: { hostname: 'example.com' },
      clarity,
    });

    pushDataLayer(buildViewItemEvent(product('k01')));
    pushDataLayer(buildAddToCartEvent(product('k01')));
    pushDataLayer(buildEngagementEvent('language_change', { to_locale: 'en' }));
    pushDataLayer(buildEngagementEvent('checkout_validation_error', { fields: 'email,point' }));
    pushDataLayer(
      buildBeginCheckoutEventFromItems(analyticsItemsForIds(['k01']), {
        shippingCost: 18,
        shippingMethod: 'paczkomat',
        userData: { em: 'buyer@example.com' },
      }),
    );
    pushDataLayer(
      buildPurchaseEventFromItems(analyticsItemsForIds(['k01']), {
        orderNo: 'ACC-1234',
        shippingCost: 18,
        shippingMethod: 'paczkomat',
        userData: { em: 'buyer@example.com' },
      }),
    );
    pushDataLayer(buildEngagementEvent('payment_failed', { status: 'requires_payment_method' }));
    pushDataLayer(buildPageViewEvent({ pageLocation: 'https://x.test/', pagePath: '/', pageTitle: 'Home', locale: 'pl' }));

    expect(clarity.mock.calls).toEqual([
      ['event', 'view_item'],
      ['event', 'add_to_cart'],
      ['event', 'checkout_validation_error'],
      ['event', 'begin_checkout'],
      ['upgrade', 'begin_checkout'],
      ['event', 'purchase'],
      ['event', 'payment_failed'],
    ]);
    // No email, order number or field list ever reaches Clarity.
    const sent = JSON.stringify(clarity.mock.calls);
    expect(sent).not.toContain('buyer@example.com');
    expect(sent).not.toContain('ACC-1234');
    expect(sent).not.toContain('email,point');
  });

  it('never calls Clarity while it is not loaded (consent denied)', () => {
    vi.stubGlobal('window', {
      dataLayer: [],
      document: { documentElement: { dataset: {} }, cookie: 'ciok_consent=denied' },
      location: { hostname: 'example.com' },
    });

    expect(() => pushDataLayer(buildAddToCartEvent(product('k01')))).not.toThrow();
    expect((window as { clarity?: unknown }).clarity).toBeUndefined();
  });

  it('stops mirroring to an SDK that is still loaded once the consent cookie is withdrawn', () => {
    const clarity = vi.fn();
    vi.stubGlobal('window', {
      dataLayer: [],
      document: { documentElement: { dataset: {} }, cookie: 'ciok_consent=denied' },
      location: { hostname: 'example.com' },
      clarity,
    });

    pushDataLayer(
      buildBeginCheckoutEventFromItems(analyticsItemsForIds(['k01']), {
        shippingCost: 18,
        shippingMethod: 'paczkomat',
      }),
    );

    expect(clarity).not.toHaveBeenCalled();
  });

  it('pushes no reset before an event without ecommerce or meta', () => {
    vi.stubGlobal('window', {
      dataLayer: [],
      document: { documentElement: { dataset: {} } },
      location: { hostname: 'example.com' },
    });

    pushDataLayer(buildEngagementEvent('language_change'));

    expect(window.dataLayer).toEqual([expect.objectContaining({ event: 'site_engagement' })]);
  });

  it('resets meta between events so a shorter content_ids list never inherits a longer one\'s tail', () => {
    vi.stubGlobal('window', {
      dataLayer: [],
      document: { documentElement: { dataset: {} } },
      location: { hostname: 'example.com' },
    });

    pushDataLayer(
      buildBeginCheckoutEventFromItems(analyticsItemsForIds(['k01', 'k02', 'k03']), {
        shippingCost: 18,
        shippingMethod: 'paczkomat',
      }),
    );
    pushDataLayer(buildViewItemEvent(product('k04')));

    // Reproduce GTM's recursive, index-by-index merge (arrays included) over the
    // pushes in order — the model the Meta tag's v2 dataLayer variables read.
    const merge = (into: Record<string, unknown>, from: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(from)) {
        if (Array.isArray(value)) {
          const target = Array.isArray(into[key]) ? (into[key] as unknown[]) : [];
          merge(target as unknown as Record<string, unknown>, value as unknown as Record<string, unknown>);
          into[key] = target;
        } else if (value && typeof value === 'object') {
          const target =
            into[key] && typeof into[key] === 'object' && !Array.isArray(into[key])
              ? (into[key] as Record<string, unknown>)
              : {};
          merge(target, value as Record<string, unknown>);
          into[key] = target;
        } else {
          into[key] = value;
        }
      }
    };
    const model: Record<string, unknown> = {};
    for (const entry of window.dataLayer as Record<string, unknown>[]) merge(model, entry);

    expect((model.meta as { content_ids: string[] }).content_ids).toEqual(['k04']);
    expect((model.meta as { contents: unknown[] }).contents).toHaveLength(1);
  });
});

describe('previously-untested builders', () => {
  it('remove_from_cart carries a single ceramic item and no meta', () => {
    const e = buildRemoveFromCartEvent(product('k01'), { currency: 'EUR' });
    expect(e.event).toBe('remove_from_cart');
    expect(e.ecommerce?.items).toHaveLength(1);
    expect(e.meta).toBeUndefined();
  });
  it('view_item wraps a ViewContent meta payload', () => {
    const e = buildViewItemEvent(product('k01'), { currency: 'EUR' });
    expect(e.event).toBe('view_item');
    expect(e.meta?.event_name).toBe('ViewContent');
  });
  it('view_item_list indexes items and carries list ids', () => {
    const e = buildViewItemListEvent([product('k01')], { itemListId: 'kubki', itemListName: 'Kubki' });
    expect(e.event).toBe('view_item_list');
    expect(e.ecommerce?.items[0].item_list_id).toBe('kubki');
    expect(e.ecommerce?.items[0].index).toBe(0);
  });
  it('select_item builds a single-item ecommerce payload', () => {
    expect(buildSelectItemEvent(product('k01')).event).toBe('select_item');
  });
  it('analyticsItemForId drops a retired print token even with a price', () => {
    // Real 6-part token format from the retired print shop.
    expect(analyticsItemForId('print:fap005:50x70:true:false:black')).toBeNull();
    expect(analyticsItemForId('print:fap005:50x70:true:false:black', 220)).toBeNull();
  });
  it('login / sign_up carry method + user_id and no ecommerce', () => {
    const l = buildLoginEvent('google', 'u-123');
    expect(l.event).toBe('login');
    expect(l).toMatchObject({ method: 'google', user_id: 'u-123' });
    expect(l.ecommerce).toBeUndefined();
    expect(buildSignUpEvent('apple', 'u-9').event).toBe('sign_up');
  });
});

describe('gift-card funnel builders', () => {
  const tier = GIFT_CARD_TIERS[1]; // gc-500
  const gc = { tierId: tier.id, amountLabel: formatGiftCardAmount(tier, 'eur'), price: 120 };

  it('add_to_cart carries a single gift-card item + Meta AddToCart, item_id = tier id', () => {
    const e = buildGiftCardAddToCartEvent(gc, { currency: 'EUR', eventId: 'evt-atc' });
    expect(e).toMatchObject({
      event: 'add_to_cart',
      event_id: 'evt-atc',
      ecommerce: {
        currency: 'EUR',
        value: 120,
        items: [{
          item_id: 'gc-500',
          item_category: 'gift-card',
          item_variant: '120 €',
          price: 120,
          quantity: 1,
        }],
      },
      meta: { event_name: 'AddToCart', content_ids: ['gc-500'], value: 120, event_id: 'evt-atc' },
    });
  });

  it('view_item wraps a ViewContent meta payload for a gift-card tier', () => {
    const e = buildGiftCardViewItemEvent(gc, { currency: 'EUR', eventId: 'evt-vi' });
    expect(e.event).toBe('view_item');
    expect(e.meta?.event_name).toBe('ViewContent');
    expect(e.ecommerce?.items[0]).toMatchObject({ item_id: 'gc-500', item_category: 'gift-card' });
  });

  it('add + view content_ids agree on the tier id (feed-parity anchor)', () => {
    const add = buildGiftCardAddToCartEvent(gc, { currency: 'EUR' });
    const view = buildGiftCardViewItemEvent(gc, { currency: 'EUR' });
    expect(add.meta?.content_ids).toEqual(['gc-500']);
    expect(view.meta?.content_ids).toEqual(['gc-500']);
  });

  it('analyticsItemForId resolves a gift-card token only with a priceOverride', () => {
    expect(analyticsItemForId('giftcard:gc-500')).toBeNull();
    const item = analyticsItemForId('giftcard:gc-500', 120);
    expect(item?.item_id).toBe('gc-500');
    expect(item?.item_category).toBe('gift-card');
    expect(item?.price).toBe(120);
  });

  it('analyticsItemForId drops a malformed gift-card token', () => {
    expect(analyticsItemForId('giftcard:not-a-tier', 120)).toBeNull();
  });
});

describe('buildMarketDirectionsEvent', () => {
  it('is its own dataLayer event (not site_engagement) with a Meta FindLocation signal', () => {
    const event = buildMarketDirectionsEvent({
      placement: 'hero_button',
      pagePath: '/en/el-medano?utm_source=qr',
      locale: 'en',
    });

    expect(event.event).toBe('market_get_directions');
    expect(event).not.toHaveProperty('engagement_type');
    expect(event.placement).toBe('hero_button');
    expect(event.page_path).toBe('/en/el-medano?utm_source=qr');
    expect(event.meta.event_name).toBe('FindLocation');
    expect(event.meta.event_id).toBe(event.event_id);
  });

  it('clears the persisted meta object before pushing, so no prior product fields leak into FindLocation', () => {
    vi.stubGlobal('window', {
      dataLayer: [],
      document: { documentElement: { dataset: {} } },
      location: { hostname: 'example.com' },
    });

    pushDataLayer(buildMarketDirectionsEvent({ placement: 'hero_button', pagePath: '/el-medano' }));

    const [clear, event] = window.dataLayer as unknown[];
    expect(clear).toEqual({ meta: null });
    expect(event).toMatchObject({ event: 'market_get_directions', meta: { event_name: 'FindLocation' } });
  });
});
