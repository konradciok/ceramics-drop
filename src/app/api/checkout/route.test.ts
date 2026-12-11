import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PromoCode } from '@/lib/promo';

type PgError = { code: string; message: string } | null;

const reserveRpc = vi.fn<
  (fn: string, params: Record<string, unknown>) => Promise<{ data: string[]; error: PgError }>
>(async () => ({ data: [], error: null }));
// claim_promo_redemption returns a boolean, not a conflict array — separate
// mock so reserve-count assertions stay reserve-only.
const claimPromoRpc = vi.fn<
  (fn: string, params: Record<string, unknown>) => Promise<{ data: boolean | null; error: PgError }>
>(async () => ({ data: true, error: null }));
// Partial mock of the promo domain: only the DB fetch is stubbed; normalize /
// eligibility / discount math run for real (they have their own unit tests).
const fetchPromoByCode = vi.fn<
  (supabase: unknown, code: string) => Promise<{ promo: PromoCode | null; redemptionCount: number }>
>(async () => ({ promo: null, redemptionCount: 0 }));
vi.mock('@/lib/promo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/promo')>();
  return { ...actual, fetchPromoByCode };
});
// The checkout's guarded release RPC (release_orphaned_checkout_hold). The
// default 'released' is the dead-attempt answer: no live order owns the hold.
const releaseHold = vi.fn<
  (fn: string, params: Record<string, unknown>) => Promise<{ data: string | null; error: PgError }>
>(async () => ({ data: 'released', error: null }));
// The trim after a successful reservation:
// .update(...).eq('order_id', id).eq('status', 'reserved').not('product_id', 'in', list)
const trimHold = vi.fn<
  (payload: Record<string, unknown>, filters: unknown[][]) => Promise<{ error: PgError }>
>(async () => ({ error: null }));
const insertOrders = vi.fn(async () => ({ error: null as PgError }));
const insertOrderItems = vi.fn(async () => ({ error: null as PgError }));
// Head-count used by the replay branch to decide whether order_items need a
// backfill. Default 1 = "items already persisted" (a healthy replay).
const countOrderItems = vi.fn(async () => ({ count: 1 as number | null, error: null as PgError }));
const updateOrderStatus = vi.fn<
  (patch: Record<string, unknown>, col: string, val: unknown) => Promise<{ error: PgError }>
>(async () => ({ error: null }));
// A second `.eq` chained onto an orders update (a status guard), recorded
// apart so updateOrderStatus keeps its (patch, col, val) shape.
const updateOrderStatusGuard = vi.fn<(patch: Record<string, unknown>, col: string, val: unknown) => void>();
const selectOrderStatus = vi.fn(async () => ({ data: { status: 'pending' } as { status: string } | null, error: null as PgError }));
// Rows the replay's delivery refresh reports updated (`.select('id')`).
// Default one row = the pending order was brought up to date.
const refreshedOrderRows = vi.fn((): { id: string }[] => [{ id: 'order' }]);
const claimPaymentMode = vi.fn(async () => ({ data: true, error: null as PgError }));
const createPaymentIntent = vi.fn(async () => ({
  id: 'pi_test',
  client_secret: 'cs_test',
}));
const cancelPaymentIntent = vi.fn(async () => ({}));
const validateCart = vi.fn(() => ({
  ok: true as const,
  items: [{ product_id: 'k01', unit_price: 9_000 }],
}));
const validateDelivery = vi.fn(() => ({
  ok: true as const,
  delivery: {
    method: 'odbior',
    contact: {
      email: 'anna@example.com',
      first_name: 'Anna',
      last_name: 'Ciok',
      phone: null,
    },
    target_point: null,
    address: null,
  },
}));
const getClientIp = vi.fn(() => '203.0.113.50');
const orderAmountGrosze = vi.fn(() => 9_000);
const orderAmountEuroCents = vi.fn(() => 2_200);
const orderAmountGBPPence = vi.fn(() => 1_900);
const toMinor = vi.fn((v: number) => Math.round(v * 100));
// Real InPost price list values (SHIPPING_PLN/EUR/GBP), minor units.
const shippingGrosze = vi.fn((method: string) => (method === 'odbior' ? 0 : method === 'paczkomat' ? 2_000 : 3_000));
const shippingEuroCents = vi.fn((method: string) => (method === 'odbior' ? 0 : method === 'paczkomat' ? 500 : 1_000));
const shippingGBPPence = vi.fn((method: string) => (method === 'odbior' ? 0 : method === 'paczkomat' ? 500 : 1_200));
// The same price list in the table shape the /v1/shipping-rates cutover reads —
// MAJOR units, since checkout now composes shippingOfCurrency with toMinor.
const DEFAULT_DOMESTIC_SHIPPING = {
  pln: { paczkomat: 20, kurier: 30, odbior: 0 },
  eur: { paczkomat: 5, kurier: 10, odbior: 0 },
  gbp: { paczkomat: 5, kurier: 12, odbior: 0 },
};
type DomesticRates = typeof DEFAULT_DOMESTIC_SHIPPING;
// Locker zones in the same mock price list: Poland is zone 'eu', so its locker
// price equals the paczkomat column above and every existing amount holds.
const DEFAULT_LOCKER_SHIPPING = {
  es: { pln: 43, eur: 10, gbp: 9 },
  west: { pln: 55, eur: 13, gbp: 12 },
  eu: { pln: 20, eur: 5, gbp: 5 },
};
const shippingOfCurrency = vi.fn(
  (currency: keyof DomesticRates, method: keyof DomesticRates['pln'], rates: DomesticRates = DEFAULT_DOMESTIC_SHIPPING) =>
    (rates[currency] ?? rates.eur)[method],
);

vi.mock('@/lib/stripe', () => ({
  getStripe: () => ({
    paymentIntents: {
      create: createPaymentIntent,
      cancel: cancelPaymentIntent,
    },
  }),
}));

vi.mock('@/lib/supabase', () => ({
  getSupabaseAdmin: () => ({
    rpc: (fn: string, params: Record<string, unknown>) =>
      fn === 'claim_checkout_payment_mode'
        ? claimPaymentMode()
        : fn === 'claim_promo_redemption'
          ? claimPromoRpc(fn, params)
          : fn === 'release_orphaned_checkout_hold'
            ? releaseHold(fn, params)
            : reserveRpc(fn, params),
    from: (table: string) => {
      if (table === 'orders') {
        return {
          insert: insertOrders,
          update: (patch: Record<string, unknown>) => ({
            // Chainable: a status guard adds a second .eq('status', …), and
            // the replay's delivery refresh / the lost-hold rollback then add
            // .select('id').
            eq: (col: string, val: unknown) => {
              const result = updateOrderStatus(patch, col, val);
              return Object.assign(result, {
                eq: (col2: string, val2: unknown) => {
                  updateOrderStatusGuard(patch, col2, val2);
                  return Object.assign(result, {
                    select: async () => {
                      const { error } = await result;
                      return { data: error ? null : refreshedOrderRows(), error };
                    },
                  });
                },
              });
            },
          }),
          select: () => ({ eq: () => ({ maybeSingle: selectOrderStatus }) }),
        };
      }
      if (table === 'order_items') {
        return {
          insert: insertOrderItems,
          select: () => ({ eq: () => countOrderItems() }),
        };
      }
      if (table === 'piece_state') {
        // Only the trim writes piece_state directly; every checkout release
        // goes through the release_orphaned_checkout_hold RPC.
        return {
          update: (payload: Record<string, unknown>) => ({
            eq: (col1: string, val1: unknown) => ({
              eq: (col2: string, val2: unknown) => ({
                not: (...args: unknown[]) => trimHold(payload, [[col1, val1], [col2, val2], args]),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  }),
}));

vi.mock('@/lib/checkout', () => ({
  validateCart,
}));

// Partial mock of private-sale: only the DB load is stubbed (no sale by default).
const loadActivePrivateSale = vi.fn<
  (supabase: unknown, token: string) => Promise<{ id: string; product_ids: string[] } | null>
>(async () => null);
vi.mock('@/lib/private-sale', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/private-sale')>();
  return { ...actual, loadActivePrivateSale };
});

vi.mock('@/lib/delivery/validate', () => ({
  validateDelivery,
}));

// The Sendcloud point re-check is its own unit (checkout-service-point.test.ts).
const verifyCheckoutServicePoint = vi.fn<
  (id: string, destination: unknown) => Promise<{ ok: true; point: Record<string, unknown> } | { ok: false; reason: string }>
>(async () => ({ ok: false, reason: 'not_found' }));
vi.mock('@/server/checkout-service-point', () => ({ verifyCheckoutServicePoint }));

vi.mock('@/lib/client-ip', () => ({
  getClientIp,
}));

vi.mock('@/lib/pricing', async () => ({
  // Real zone composition: checkout's locker price must come from it.
  deliveryRatesForZone: (await vi.importActual<typeof import('@/lib/pricing')>('@/lib/pricing')).deliveryRatesForZone,
  orderAmountGrosze,
  orderAmountEuroCents,
  orderAmountGBPPence,
  toMinor,
  shippingGrosze,
  shippingEuroCents,
  shippingGBPPence,
  shippingOfCurrency,
  DEFAULT_DOMESTIC_SHIPPING,
  DEFAULT_LOCKER_SHIPPING,
}));

// Real shipping-rates/get.ts (getShippingRatesForCheckout) runs for real in
// every test — CATALOG_SOURCE defaults to 'code' in this file, so it
// short-circuits to CODE_SHIPPING_RATES (the two constant tables above and the
// print-shipping international table) without touching this mock. The two tests
// that stub CATALOG_SOURCE=db get the same values back from here, so the
// cutover cannot change any expected amount — only where they came from.
const loadShippingRatesFromDb = vi.fn(async () => ({
  domestic: DEFAULT_DOMESTIC_SHIPPING,
  international: (await import('@/lib/print-shipping')).DEFAULT_INTERNATIONAL_SHIPPING,
  lockers: DEFAULT_LOCKER_SHIPPING,
}));
vi.mock('@/lib/shipping-rates/load', () => ({ loadShippingRatesFromDb }));

// The free-shipping threshold seam (src/lib/free-shipping.ts). null = unset,
// as in production until the owner switches it on; the threshold suite below
// injects a value. The pure helpers stay real.
let freeShippingThresholdValue: number | null = null;
vi.mock('@/lib/free-shipping', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/free-shipping')>();
  return { ...actual, freeShippingThreshold: () => freeShippingThresholdValue };
});

// The gift-card-balance branch hands the priced order to this server module.
const checkoutWithGiftCard = vi.fn<(args: { order: Record<string, unknown> }) => Promise<{ client_secret: string }>>(
  async () => ({ client_secret: 'cs_balance' }),
);
vi.mock('@/server/gift-card-checkout', () => ({ checkoutWithGiftCard }));

const sendCheckoutStartedEvent = vi.fn(async () => {});
vi.mock('@/lib/resend-events', () => ({ sendCheckoutStartedEvent }));

const sentryCaptureMessage = vi.fn();
vi.mock('@sentry/nextjs', () => ({ captureMessage: sentryCaptureMessage, captureException: vi.fn() }));

// Mutable so a test can drop the PMC secret; reset in beforeEach.
let cfEnv: Record<string, string | undefined> = { STRIPE_PAYMENT_METHOD_CONFIGURATION_ID: 'pmc_test_env' };
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({
    ctx: { waitUntil: (p: Promise<unknown>) => void p },
    env: cfEnv,
  }),
}));

// Real auth-session module with only the checkout refresh deadline shrunk, so
// the stalled-auth regression test completes in milliseconds instead of the
// production 2 s.
vi.mock('@/lib/auth/session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/session')>();
  return { ...actual, CHECKOUT_AUTH_REFRESH_TIMEOUT_MS: 100 };
});

describe('POST /api/checkout', () => {
  it('cannot reopen a balance attempt as a cash-only payment when a tab loses its card code', async () => {
    const { POST } = await import('./route');
    claimPaymentMode.mockResolvedValueOnce({ data: false, error: null });
    const response = await POST(new Request('http://localhost/api/checkout', { method: 'POST', body: JSON.stringify({ ids: ['k01'], locale: 'pl', delivery_method: 'odbior', attemptId: '00000000-0000-0000-0000-000000000001' }) }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'gift_card_attempt_conflict' });
    expect(createPaymentIntent).not.toHaveBeenCalled(); expect(reserveRpc).not.toHaveBeenCalled(); expect(releaseHold).not.toHaveBeenCalled();
  });
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    cfEnv = { STRIPE_PAYMENT_METHOD_CONFIGURATION_ID: 'pmc_test_env' };
  });

  it('returns 429 after the per-IP checkout budget is exhausted', async () => {
    const { POST } = await import('./route');
    const makeReq = () =>
      new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          ids: ['k01'],
          locale: 'pl',
          delivery_method: 'odbior',
          contact: {
            email: 'anna@example.com',
            first_name: 'Anna',
            last_name: 'Ciok',
          },
        }),
      });

    let lastResponse: Response | null = null;
    for (let i = 0; i < 31; i += 1) {
      lastResponse = await POST(makeReq());
    }

    expect(lastResponse?.status).toBe(429);
    expect(await lastResponse?.json()).toEqual({ error: 'rate_limited' });
    const retryAfter = Number(lastResponse?.headers.get('Retry-After'));
    expect(retryAfter).toBeGreaterThan(0);
    // Each allowed checkout reserves, then confirms its hold after the insert.
    expect(reserveRpc).toHaveBeenCalledTimes(60);
    expect(createPaymentIntent).toHaveBeenCalledTimes(30);
  });

  it('shares one "unknown" bucket in production when the client IP is absent', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    getClientIp.mockReturnValue(null as unknown as string);
    try {
      const { POST } = await import('./route');
      const makeReq = () =>
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify({
            ids: ['k01'],
            locale: 'pl',
            delivery_method: 'odbior',
            contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok' },
          }),
        });

      let lastResponse: Response | null = null;
      for (let i = 0; i < 31; i += 1) {
        lastResponse = await POST(makeReq());
      }

      // No IP, but production must not fail open — all 31 share the 'unknown' bucket.
      expect(lastResponse?.status).toBe(429);
      expect(createPaymentIntent).toHaveBeenCalledTimes(30);
    } finally {
      vi.unstubAllEnvs();
      getClientIp.mockReturnValue('203.0.113.50');
    }
  });

  it('rejects a withdrawn-family piece with 400 not_for_sale before reserving or charging', async () => {
    validateCart.mockReturnValueOnce(
      { ok: false, reason: 'not_for_sale' } as unknown as ReturnType<typeof validateCart>,
    );
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        ids: ['w03'],
        locale: 'pl',
        delivery_method: 'odbior',
        contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok' },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'not_for_sale' });
    // The payment boundary: no reservation, no Stripe PaymentIntent.
    expect(reserveRpc).not.toHaveBeenCalled();
    expect(createPaymentIntent).not.toHaveBeenCalled();
  });

  it('refuses a stale print token (prints moved to their own shop) with 400 before reserving or charging', async () => {
    validateCart.mockReturnValueOnce(
      { ok: false, reason: 'not_for_sale' } as unknown as ReturnType<typeof validateCart>,
    );
    const { POST } = await import('./route');
    const res = await POST(
      new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ ids: ['print:fap001:50x70:true:false:black'] })),
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'not_for_sale' });
    expect(reserveRpc).not.toHaveBeenCalled();
    expect(createPaymentIntent).not.toHaveBeenCalled();
    expect(insertOrders).not.toHaveBeenCalled();
  });

  it('uses EUR currency when locale is es', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        ids: ['k01'],
        locale: 'es',
        delivery_method: 'odbior',
        contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok' },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(createPaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'eur' }),
      expect.anything(),
    );
  });

  it('uses PLN currency when locale is pl', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        ids: ['k01'],
        locale: 'pl',
        delivery_method: 'odbior',
        contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok' },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(createPaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'pln' }),
      expect.anything(),
    );
  });

  it('passes the payment_method_configuration to Stripe', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        ids: ['k01'],
        locale: 'pl',
        delivery_method: 'odbior',
        contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok' },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(createPaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        payment_method_configuration: 'pmc_test_env',
      }),
      expect.anything(),
    );
  });

  const VALID_ATTEMPT_ID = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
  // The guarded release of this attempt's own (non-private-sale) hold.
  const RELEASE_OWN_HOLD = [
    'release_orphaned_checkout_hold',
    { p_order_id: VALID_ATTEMPT_ID, p_target_status: 'available' },
  ] as const;

  const makeCheckoutBody = (overrides: Record<string, unknown> = {}) => ({
    ids: ['k01'],
    locale: 'pl',
    delivery_method: 'odbior',
    contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok' },
    ...overrides,
  });

  // Every success response carries `amounts`: the minor-unit figures the
  // PaymentIntent was priced from, so the cart renders what will actually be
  // charged instead of its own code-default estimate. For the default body
  // above that's the k01 ceramic at 9 000 gr with free 'odbior' pickup.
  const DEFAULT_AMOUNTS = { currency: 'pln', subtotal: 9_000, shipping: 0, discount: 0, total: 9_000 };
  const amountsWith = (overrides: Partial<typeof DEFAULT_AMOUNTS> = {}) => ({ ...DEFAULT_AMOUNTS, ...overrides });

  it('passes a Stripe idempotency key derived from the supplied attemptId', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(createPaymentIntent).toHaveBeenCalledWith(
      expect.anything(),
      { idempotencyKey: `pi_create_${VALID_ATTEMPT_ID}` },
    );
  });

  it('uses a valid supplied attemptId as the order id (reserve RPC + orders insert)', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(reserveRpc).toHaveBeenCalledWith(
      'reserve_pieces',
      expect.objectContaining({ p_order_id: VALID_ATTEMPT_ID }),
    );
    expect(insertOrders).toHaveBeenCalledWith(
      expect.objectContaining({ id: VALID_ATTEMPT_ID }),
    );
  });

  it('trims the attempt\'s hold to the cart after reserving (a hold handed over by the payment-step edit can be wider)', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(trimHold).toHaveBeenCalledWith(
      { status: 'available', reserved_until: null, order_id: null },
      [['order_id', VALID_ATTEMPT_ID], ['status', 'reserved'], ['product_id', 'in', '("k01")']],
    );
  });

  it('a failed trim does not fail the checkout (markPaid sells only the line items)', async () => {
    trimHold.mockResolvedValueOnce({ error: { message: 'db down' } as PgError });
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    consoleErrorSpy.mockRestore();
    expect(res.status).toBe(200);
  });

  it('captures full marketing context (including ad identifiers) when consent is granted', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      headers: { Cookie: 'ciok_consent=granted' },
      body: JSON.stringify(
        makeCheckoutBody({
          attemptId: VALID_ATTEMPT_ID,
          marketing_cookies: {
            fbp: 'fb.1.111.222',
            fbc: 'fb.1.111.333',
            ga_client_id: 'GA1.1.111.222',
            ga_session_id: '999',
          },
        }),
      ),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(insertOrders).toHaveBeenCalledWith(
      expect.objectContaining({
        marketing: expect.objectContaining({
          consent: 'granted',
          fbp: 'fb.1.111.222',
          fbc: 'fb.1.111.333',
          ga_client_id: 'GA1.1.111.222',
          ga_session_id: '999',
          ip: '203.0.113.50',
        }),
      }),
    );
  });

  it('drops ad identifiers from marketing context when consent is denied', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      headers: { Cookie: 'ciok_consent=denied' },
      body: JSON.stringify(
        makeCheckoutBody({
          attemptId: VALID_ATTEMPT_ID,
          marketing_cookies: {
            fbp: 'fb.1.111.222',
            fbc: 'fb.1.111.333',
            ga_client_id: 'GA1.1.111.222',
            ga_session_id: '999',
          },
        }),
      ),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(insertOrders).toHaveBeenCalledWith(
      expect.objectContaining({
        marketing: {
          consent: 'denied',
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
          captured_at: expect.any(String),
          email_opt_in: false,
          email_opt_in_at: null,
        },
      }),
    );
  });

  it('records the marketing email opt-in with a timestamp, even when cookie consent is denied', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      headers: { Cookie: 'ciok_consent=denied' },
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, marketing_email_opt_in: true })),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const marketing = ((insertOrders.mock.calls as unknown as Array<[{ marketing: Record<string, unknown> }]>)[0][0]).marketing;
    expect(marketing).toMatchObject({ consent: 'denied', email_opt_in: true });
    expect(marketing.email_opt_in_at).toBe(marketing.captured_at);
  });

  it('treats anything but a literal true as no marketing email opt-in', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      headers: { Cookie: 'ciok_consent=granted' },
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, marketing_email_opt_in: 'true' })),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(insertOrders).toHaveBeenCalledWith(
      expect.objectContaining({
        marketing: expect.objectContaining({ consent: 'granted', email_opt_in: false, email_opt_in_at: null }),
      }),
    );
  });

  it('stores Google Ads click ids when consent is granted and drops malformed ones', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      headers: { Cookie: 'ciok_consent=granted' },
      body: JSON.stringify(
        makeCheckoutBody({
          attemptId: VALID_ATTEMPT_ID,
          marketing_cookies: {
            gclid: 'Cj0KCQjw_valid-Gclid123',
            gbraid: "x'); drop table orders;--", // not a URL-safe token → rejected
            wbraid: 42, // wrong type → rejected
          },
        }),
      ),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(insertOrders).toHaveBeenCalledWith(
      expect.objectContaining({
        marketing: expect.objectContaining({
          consent: 'granted',
          gclid: 'Cj0KCQjw_valid-Gclid123',
          gbraid: null,
          wbraid: null,
        }),
      }),
    );
  });

  it('never stores Google Ads click ids when consent is denied', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      headers: { Cookie: 'ciok_consent=denied' },
      body: JSON.stringify(
        makeCheckoutBody({
          attemptId: VALID_ATTEMPT_ID,
          marketing_cookies: { gclid: 'Cj0KCQjw_valid-Gclid123', gbraid: 'AAAAvalidGbraid1', wbraid: 'BBBBvalidWbraid1' },
        }),
      ),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(insertOrders).toHaveBeenCalledWith(
      expect.objectContaining({
        marketing: expect.objectContaining({ consent: 'denied', gclid: null, gbraid: null, wbraid: null }),
      }),
    );
  });

  it('falls back to a server-generated order id when attemptId is absent or malformed (no 400)', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: 'not-a-uuid' })),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const [, rpcArgs] = reserveRpc.mock.calls[0];
    expect(rpcArgs.p_order_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(rpcArgs.p_order_id).not.toBe('not-a-uuid');
  });

  it('replays a duplicate-key orders insert (23505) as a success: same client_secret, no cancel, no release', async () => {
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ client_secret: 'cs_test', amounts: DEFAULT_AMOUNTS });
    expect(cancelPaymentIntent).not.toHaveBeenCalled();
    expect(releaseHold).not.toHaveBeenCalled();
    expect(insertOrderItems).not.toHaveBeenCalled();
  });

  it("a replay brings the pending order's delivery up to date (another point picked after a lost response)", async () => {
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
    validateDelivery.mockReturnValueOnce({
      ok: true as const,
      delivery: {
        method: 'paczkomat',
        contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok', phone: '+48123456789' },
        country: 'PL',
        target_point: 'KRA010',
      },
    } as unknown as ReturnType<typeof validateDelivery>);
    const { POST } = await import('./route');
    const res = await POST(
      new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, delivery_method: 'paczkomat' })),
      }),
    );
    expect(res.status).toBe(200);
    expect(updateOrderStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        inpost_target_point: 'KRA010',
        delivery_country: 'PL',
        shipping_channel: 'inpost_shipx',
        delivery_point: null,
      }),
      'id',
      VALID_ATTEMPT_ID,
    );
  });

  it('a replay whose delivery refresh fails answers 409 checkout_in_progress, never the client_secret', async () => {
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
    updateOrderStatus.mockResolvedValueOnce({ error: { code: 'XX000', message: 'db down' } });
    const { POST } = await import('./route');
    const res = await POST(
      new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
    expect(cancelPaymentIntent).not.toHaveBeenCalled();
    expect(releaseHold).not.toHaveBeenCalled();
  });

  it('a replay whose refresh finds the order no longer pending answers 409 checkout_in_progress', async () => {
    // Paid (webhook) between the status read and the refresh: zero rows updated.
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
    refreshedOrderRows.mockReturnValueOnce([]);
    const { POST } = await import('./route');
    const res = await POST(
      new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
    expect(cancelPaymentIntent).not.toHaveBeenCalled();
    expect(releaseHold).not.toHaveBeenCalled();
  });

  it('replay BACKFILLS order_items when the first attempt died between the two inserts', async () => {
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
    countOrderItems.mockResolvedValueOnce({ count: 0, error: null });
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ client_secret: 'cs_test', amounts: DEFAULT_AMOUNTS });
    expect(insertOrderItems).toHaveBeenCalledTimes(1);
    expect(cancelPaymentIntent).not.toHaveBeenCalled();
    expect(releaseHold).not.toHaveBeenCalled();
  });

  it('replay with an items-count failure answers 409 checkout_in_progress (client keeps attemptId, retries)', async () => {    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
    countOrderItems.mockResolvedValueOnce({ count: null, error: { code: 'PGRST', message: 'db down' } });
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
    // Never hand out the client_secret, never cancel the possibly-live PI.
    expect(insertOrderItems).not.toHaveBeenCalled();
    expect(cancelPaymentIntent).not.toHaveBeenCalled();
    expect(releaseHold).not.toHaveBeenCalled();
  });

  it('replay with an ANOMALOUS persisted item count (not 0, not the cart size) answers 409 order_conflict', async () => {
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
    // A healthy atomic insert persists exactly valid.items.length (1) rows;
    // any other count means duplicated/partial rows — never return the secret.
    countOrderItems.mockResolvedValueOnce({ count: 3, error: null });
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'order_conflict' });
    expect(insertOrderItems).not.toHaveBeenCalled();
    expect(releaseHold).not.toHaveBeenCalled();
  });

  it('rejects a replay of a non-pending order with 409, frees the hold its own reserve call took, AND cancels the orphaned fresh PI', async () => {
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'expired' }, error: null });
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'order_conflict' });
    // This request re-reserved the pieces before hitting the conflict; leaving
    // that 15-min hold live would make the buyer's next (fresh-attemptId) click
    // collide with it — 409 unavailable, cart wiped. Release it, status-scoped
    // so rows a paid order already flipped to 'sold' are never touched.
    expect(releaseHold).toHaveBeenCalledWith(...RELEASE_OWN_HOLD);
    // The PI create above minted a FRESH PaymentIntent (same idempotency key,
    // expired after ~24h) with no orders row and no cron path to reap it —
    // best-effort cancel it so it isn't stranded (F3 of the final review).
    expect(cancelPaymentIntent).toHaveBeenCalledWith('pi_test');
  });

  it('order_conflict replay: cancel rejection does not change the 409 response', async () => {
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'expired' }, error: null });
    cancelPaymentIntent.mockRejectedValueOnce(new Error('stripe down'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { POST } = await import('./route');
      const req = new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      });

      const res = await POST(req);
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'order_conflict' });
      expect(errSpy).toHaveBeenCalledWith(
        expect.stringContaining('order_conflict'),
        'pi_test',
        expect.any(Error),
      );
    } finally {
      errSpy.mockRestore();
    }
  });

  it('releases the hold and responds 502 when Stripe PI creation fails', async () => {
    createPaymentIntent.mockRejectedValueOnce(new Error('stripe down'));
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'stripe_failed' });
    expect(releaseHold).toHaveBeenCalledWith(...RELEASE_OWN_HOLD);
  });

  it('releases the hold, reports to Sentry, and responds 502 when STRIPE_PAYMENT_METHOD_CONFIGURATION_ID is missing — without calling Stripe', async () => {
    cfEnv = {};
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'stripe_failed' });
    expect(releaseHold).toHaveBeenCalledWith(...RELEASE_OWN_HOLD);
    expect(createPaymentIntent).not.toHaveBeenCalled();
    expect(sentryCaptureMessage).toHaveBeenCalledWith('checkout_missing_pmc_secret');
  });

  it('idempotency_key_in_use → 409 checkout_in_progress, hold NOT released (a concurrent same-attempt POST owns it)', async () => {
    createPaymentIntent.mockRejectedValueOnce(
      Object.assign(new Error('idempotency key in use'), { code: 'idempotency_key_in_use' }),
    );
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    // 409 checkout_in_progress (not 502 stripe_failed): the client keeps the
    // attemptId, so a retry replays onto the winner's checkout instead of a
    // fresh attempt that would 409-unavailable against its own live hold.
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
    // The winning tab's checkout is mid-flight on this same hold — releasing it
    // here would relist pieces its buyer is about to pay for (double-sell).
    expect(releaseHold).not.toHaveBeenCalled();
  });

  it('idempotency_error + a pending order already owns this attemptId → 409 order_conflict, hold NOT released', async () => {
    createPaymentIntent.mockRejectedValueOnce(
      Object.assign(new Error('Keys for idempotent requests can only be used with the same parameters'), {
        type: 'idempotency_error',
      }),
    );
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'order_conflict' });
    // A live checkout (this same attemptId) owns the hold and possibly a
    // client_secret already in flight — releasing here would double-sell.
    expect(releaseHold).not.toHaveBeenCalled();
    // No PI was created (the create call itself threw) — nothing to cancel.
    expect(cancelPaymentIntent).not.toHaveBeenCalled();
  });

  it("recognises the Stripe SDK's own idempotency error (type 'StripeIdempotencyError') — pending order → 409, hold kept", async () => {
    const { errors } = (await vi.importActual<typeof import('stripe')>('stripe')).default;
    createPaymentIntent.mockRejectedValueOnce(
      new errors.StripeIdempotencyError({ type: 'idempotency_error', message: 'Keys for idempotent requests can only be used with the same parameters' }),
    );
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
    const { POST } = await import('./route');
    const res = await POST(
      new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'order_conflict' });
    expect(releaseHold).not.toHaveBeenCalled();
  });

  it('idempotency_error + no order row for this attemptId → release called, 502 stripe_failed', async () => {
    createPaymentIntent.mockRejectedValueOnce(
      Object.assign(new Error('Keys for idempotent requests can only be used with the same parameters'), {
        raw: { type: 'idempotency_error' },
      }),
    );
    selectOrderStatus.mockResolvedValueOnce({ data: null, error: null });
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'stripe_failed' });
    // No live order for this attemptId — a prior attempt died before the
    // orders insert. Safe to release, same as the generic Stripe-failure path.
    expect(releaseHold).toHaveBeenCalledWith(...RELEASE_OWN_HOLD);
  });

  it('idempotency_error + order status lookup FAILS → 409 checkout_in_progress, no release, no cancel', async () => {
    createPaymentIntent.mockRejectedValueOnce(
      Object.assign(new Error('Keys for idempotent requests can only be used with the same parameters'), {
        type: 'idempotency_error',
      }),
    );
    selectOrderStatus.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'db down' } });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { POST } = await import('./route');
      const req = new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      });

      const res = await POST(req);
      // A failed lookup must NOT be read as "no pending order": a live
      // checkout may own this hold, so releasing (or canceling anything)
      // on unknown state risks a double-sell. In-progress lets the client
      // keep the attemptId and re-run the check on retry.
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
      expect(releaseHold).not.toHaveBeenCalled();
      expect(cancelPaymentIntent).not.toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });

  it('duplicate-key insert (23505) + order status lookup FAILS → 409 checkout_in_progress, no release, no cancel', async () => {
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'db down' } });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { POST } = await import('./route');
      const req = new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      });

      const res = await POST(req);
      // If this is really a replay, the PI just created is the SAME live PI
      // (idempotent create) — canceling it on a guessed state would kill a
      // payment mid-flight, and releasing would relist held pieces.
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
      expect(releaseHold).not.toHaveBeenCalled();
      expect(cancelPaymentIntent).not.toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });

  describe('same-attemptId race: a failed twin never frees a live hold', () => {
    const idempotencyError = () =>
      Object.assign(new Error('Keys for idempotent requests can only be used with the same parameters'), {
        type: 'idempotency_error',
      });

    it('generic Stripe failure while a twin\'s live order owns the hold → 409 checkout_in_progress, nothing freed', async () => {
      createPaymentIntent.mockRejectedValueOnce(new Error('stripe down'));
      releaseHold.mockResolvedValueOnce({ data: 'live_order', error: null });
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
        }),
      );
      // The twin's buyer has a payable checkout on this hold. In-progress keeps
      // the attemptId, so a retry replays onto that order.
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
      expect(releaseHold).toHaveBeenCalledWith(...RELEASE_OWN_HOLD);
      expect(cancelPaymentIntent).not.toHaveBeenCalled();
    });

    it('idempotency_error, no order seen, but the twin inserts before the release → 409 order_conflict, nothing freed', async () => {
      createPaymentIntent.mockRejectedValueOnce(idempotencyError());
      selectOrderStatus.mockResolvedValueOnce({ data: null, error: null });
      // Between the status read and the release, the twin's order landed:
      // the guarded RPC sees it and frees nothing.
      releaseHold.mockResolvedValueOnce({ data: 'live_order', error: null });
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
        }),
      );
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'order_conflict' });
      expect(releaseHold).toHaveBeenCalledWith(...RELEASE_OWN_HOLD);
    });

    it('a release RPC failure frees nothing and answers 409 checkout_in_progress (ownership unknown, keep the attemptId)', async () => {
      createPaymentIntent.mockRejectedValueOnce(new Error('stripe down'));
      releaseHold.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'function not found' } });
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        const { POST } = await import('./route');
        const res = await POST(
          new Request('http://localhost/api/checkout', {
            method: 'POST',
            body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
          }),
        );
        expect(res.status).toBe(409);
        expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
        expect(errSpy).toHaveBeenCalledWith('checkout: failed to release hold for order', VALID_ATTEMPT_ID, expect.any(Error));
      } finally {
        errSpy.mockRestore();
      }
    });

    it('idempotency_error, no order seen, and the release RPC fails → 409 checkout_in_progress, not 502', async () => {
      createPaymentIntent.mockRejectedValueOnce(idempotencyError());
      selectOrderStatus.mockResolvedValueOnce({ data: null, error: null });
      releaseHold.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'db down' } });
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        const { POST } = await import('./route');
        const res = await POST(
          new Request('http://localhost/api/checkout', {
            method: 'POST',
            body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
          }),
        );
        expect(res.status).toBe(409);
        expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
      } finally {
        errSpy.mockRestore();
      }
    });

    it('confirms the hold AFTER the orders insert and before answering with the client_secret', async () => {
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
        }),
      );
      expect(res.status).toBe(200);
      expect(reserveRpc).toHaveBeenCalledTimes(2);
      const confirm = ['reserve_pieces', { p_ids: ['k01'], p_order_id: VALID_ATTEMPT_ID, p_ttl_secs: 900 }];
      expect(reserveRpc.mock.calls[0]).toEqual(confirm);
      expect(reserveRpc.mock.calls[1]).toEqual(confirm);
      expect(insertOrders.mock.invocationCallOrder[0]).toBeLessThan(reserveRpc.mock.invocationCallOrder[1]);
      expect(releaseHold).not.toHaveBeenCalled();
    });

    it('hold lost by the time the order exists → no client_secret: PI canceled, order failed (pending only), hold released, 409 unavailable', async () => {
      reserveRpc
        .mockResolvedValueOnce({ data: [], error: null }) // reservation
        .mockResolvedValueOnce({ data: ['k01'], error: null }); // confirm: another buyer holds it
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
        }),
      );
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'unavailable', sold: ['k01'] });
      expect(cancelPaymentIntent).toHaveBeenCalledWith('pi_test');
      expect(updateOrderStatus).toHaveBeenCalledWith({ status: 'failed' }, 'id', VALID_ATTEMPT_ID);
      expect(updateOrderStatusGuard).toHaveBeenCalledWith({ status: 'failed' }, 'status', 'pending');
      expect(releaseHold).toHaveBeenCalledWith(...RELEASE_OWN_HOLD);
      expect(sendCheckoutStartedEvent).not.toHaveBeenCalled();
      expect(sentryCaptureMessage).toHaveBeenCalledWith('checkout_hold_lost', {
        level: 'warning',
        extra: { order_id: VALID_ATTEMPT_ID, replay: false, conflicts: ['k01'] },
      });
    });

    it('hold lost: the order is marked failed BEFORE the PI is canceled (a replay can no longer pass its pending refresh)', async () => {
      reserveRpc
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: ['k01'], error: null });
      const { POST } = await import('./route');
      await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
        }),
      );
      const failedAt = updateOrderStatus.mock.invocationCallOrder[
        updateOrderStatus.mock.calls.findIndex(([patch]) => patch.status === 'failed')
      ];
      expect(failedAt).toBeLessThan(cancelPaymentIntent.mock.invocationCallOrder[0]);
    });

    it('hold lost, but marking the order failed errors → 409 checkout_in_progress: PI and hold kept', async () => {
      reserveRpc
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: ['k01'], error: null });
      updateOrderStatus.mockImplementation(async (patch) =>
        patch.status === 'failed' ? { error: { code: 'XX000', message: 'db down' } } : { error: null },
      );
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        const { POST } = await import('./route');
        const res = await POST(
          new Request('http://localhost/api/checkout', {
            method: 'POST',
            body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
          }),
        );
        expect(res.status).toBe(409);
        expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
        expect(cancelPaymentIntent).not.toHaveBeenCalled();
        expect(releaseHold).not.toHaveBeenCalled();
      } finally {
        errSpy.mockRestore();
        updateOrderStatus.mockImplementation(async () => ({ error: null }));
      }
    });

    it('hold lost, but the order is no longer pending (a twin replay\'s PI got paid) → PI not canceled, hold not released', async () => {
      reserveRpc
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: ['k01'], error: null });
      refreshedOrderRows.mockReturnValueOnce([]);
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
        }),
      );
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'unavailable', sold: ['k01'] });
      expect(cancelPaymentIntent).not.toHaveBeenCalled();
      expect(releaseHold).not.toHaveBeenCalled();
    });

    it('confirm RPC fails → 409 checkout_in_progress: no client_secret, but the order and PI are kept', async () => {
      reserveRpc
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: [], error: { code: 'XX000', message: 'db down' } });
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
        }),
      );
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
      expect(cancelPaymentIntent).not.toHaveBeenCalled();
      expect(updateOrderStatus).not.toHaveBeenCalledWith({ status: 'failed' }, 'id', VALID_ATTEMPT_ID);
      expect(releaseHold).not.toHaveBeenCalled();
      expect(sentryCaptureMessage).toHaveBeenCalledWith('checkout_hold_confirm_failed', {
        level: 'warning',
        extra: { order_id: VALID_ATTEMPT_ID, replay: false },
      });
    });

    it('replay that finds the hold lost → 409 unavailable, but never cancels the (possibly buyer-held) PI', async () => {
      insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
      selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
      reserveRpc
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: ['k01'], error: null });
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
        }),
      );
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'unavailable', sold: ['k01'] });
      expect(cancelPaymentIntent).not.toHaveBeenCalled();
      expect(updateOrderStatus).not.toHaveBeenCalledWith({ status: 'failed' }, 'id', VALID_ATTEMPT_ID);
      expect(releaseHold).not.toHaveBeenCalled();
    });

    it('private sale: confirm re-checks with the token, and a lost hold returns its pieces to sold', async () => {
      loadActivePrivateSale.mockResolvedValueOnce({ id: 'ps_1', product_ids: ['k01'] });
      reserveRpc
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: ['__invalid_token__'], error: null });
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, private_sale_token: 'tok_abc' })),
        }),
      );
      expect(res.status).toBe(410);
      expect(await res.json()).toEqual({ error: 'private_sale_invalid' });
      const confirm = [
        'reserve_private_sale_pieces',
        { p_token: 'tok_abc', p_ids: ['k01'], p_order_id: VALID_ATTEMPT_ID, p_ttl_secs: 900 },
      ];
      expect(reserveRpc.mock.calls).toEqual([confirm, confirm]);
      expect(cancelPaymentIntent).toHaveBeenCalledWith('pi_test');
      expect(releaseHold).toHaveBeenCalledWith('release_orphaned_checkout_hold', {
        p_order_id: VALID_ATTEMPT_ID,
        p_target_status: 'sold',
      });
    });

    describe('two interleaved POSTs on one hold', () => {
      const OTHER_BUYER = 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22';
      type Piece = { status: 'available' | 'reserved'; order_id: string | null };

      // In-memory piece_state + orders with the semantics reserve_pieces and
      // release_orphaned_checkout_hold give them, so a test can step two
      // same-attemptId POSTs through the race. All requests share one attemptId.
      function installInventory() {
        const pieces: Record<string, Piece> = { k01: { status: 'available', order_id: null } };
        const orders = new Map<string, string>();
        reserveRpc.mockImplementation(async (_fn, params) => {
          const orderId = params.p_order_id as string;
          const ids = params.p_ids as string[];
          const conflicts = ids.filter(
            (id) => !(pieces[id].status === 'available' || pieces[id].order_id === orderId),
          );
          if (conflicts.length === 0) for (const id of ids) pieces[id] = { status: 'reserved', order_id: orderId };
          return { data: conflicts, error: null };
        });
        releaseHold.mockImplementation(async (_fn, params) => {
          const status = orders.get(params.p_order_id as string);
          if (status === 'pending' || status === 'paid') return { data: 'live_order', error: null };
          for (const piece of Object.values(pieces)) {
            if (piece.order_id === params.p_order_id) Object.assign(piece, { status: 'available', order_id: null });
          }
          return { data: 'released', error: null };
        });
        insertOrders.mockImplementation(async () => {
          orders.set(VALID_ATTEMPT_ID, 'pending');
          return { error: null };
        });
        // The only orders update in these flows is the pending → failed rollback.
        updateOrderStatus.mockImplementation(async (patch) => {
          if (orders.get(VALID_ATTEMPT_ID) === 'pending') orders.set(VALID_ATTEMPT_ID, patch.status as string);
          return { error: null };
        });
        return { pieces, orders };
      }

      // Request A has created its PaymentIntent (held open here) but not yet
      // inserted its order; request B, same attemptId, fails at Stripe.
      async function startTwinRace() {
        let resolveA!: (pi: { id: string; client_secret: string }) => void;
        createPaymentIntent
          .mockImplementationOnce(() => new Promise((resolve) => { resolveA = resolve; }))
          .mockRejectedValueOnce(idempotencyError());
        selectOrderStatus.mockResolvedValueOnce({ data: null, error: null });
        const { POST } = await import('./route');
        const post = () =>
          POST(
            new Request('http://localhost/api/checkout', {
              method: 'POST',
              body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
            }),
          );
        const a = post();
        await vi.waitFor(() => expect(createPaymentIntent).toHaveBeenCalledTimes(1));
        const b = await post();
        return { a, b, resolveA: (pi: { id: string; client_secret: string }) => resolveA(pi) };
      }

      const resetInventory = () =>
        [reserveRpc, releaseHold, insertOrders, updateOrderStatus, createPaymentIntent, selectOrderStatus].forEach((m) =>
          m.mockReset(),
        );

      it('dead twin: B frees the hold, and A — inserting after another buyer took the piece — never hands out its client_secret', async () => {
        const inv = installInventory();
        try {
          const { a, b, resolveA } = await startTwinRace();
          // B saw no order: to B the attempt is dead, and it frees the hold.
          expect(b.status).toBe(502);
          expect(inv.pieces.k01).toEqual({ status: 'available', order_id: null });
          // Another buyer reserves the freed piece before A inserts its order.
          inv.pieces.k01 = { status: 'reserved', order_id: OTHER_BUYER };
          resolveA({ id: 'pi_a', client_secret: 'cs_a' });
          const resA = await a;
          expect(resA.status).toBe(409);
          expect(await resA.json()).toEqual({ error: 'unavailable', sold: ['k01'] });
          expect(cancelPaymentIntent).toHaveBeenCalledWith('pi_a');
          expect(inv.orders.get(VALID_ATTEMPT_ID)).toBe('failed');
          // The other buyer's hold is untouched.
          expect(inv.pieces.k01).toEqual({ status: 'reserved', order_id: OTHER_BUYER });
        } finally {
          resetInventory();
        }
      });

      it('dead twin, piece still free: A re-takes the hold before answering, so its checkout stays covered', async () => {
        const inv = installInventory();
        try {
          const { a, b, resolveA } = await startTwinRace();
          expect(b.status).toBe(502);
          resolveA({ id: 'pi_a', client_secret: 'cs_a' });
          const resA = await a;
          expect(resA.status).toBe(200);
          expect(await resA.json()).toEqual(expect.objectContaining({ client_secret: 'cs_a' }));
          expect(inv.pieces.k01).toEqual({ status: 'reserved', order_id: VALID_ATTEMPT_ID });
        } finally {
          resetInventory();
        }
      });

      it('in-flight twin: once A\'s order exists, B frees nothing even after a stale "no order" read', async () => {
        const inv = installInventory();
        try {
          const { POST } = await import('./route');
          const post = () =>
            POST(
              new Request('http://localhost/api/checkout', {
                method: 'POST',
                body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
              }),
            );
          const resA = await post();
          expect(resA.status).toBe(200);
          createPaymentIntent.mockRejectedValueOnce(idempotencyError());
          // B read the order status just before A's insert landed.
          selectOrderStatus.mockResolvedValueOnce({ data: null, error: null });
          const resB = await post();
          expect(resB.status).toBe(409);
          expect(await resB.json()).toEqual({ error: 'order_conflict' });
          expect(inv.pieces.k01).toEqual({ status: 'reserved', order_id: VALID_ATTEMPT_ID });
        } finally {
          resetInventory();
        }
      });
    });
  });

  it('fires checkout_started exactly once for a fresh order, and NOT on a replayed POST', async () => {
    const makeReq = () =>
      new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      });
    const { POST } = await import('./route');

    // Fresh checkout → the abandoned-cart automation event fires.
    const res1 = await POST(makeReq());
    expect(res1.status).toBe(200);
    expect(sendCheckoutStartedEvent).toHaveBeenCalledTimes(1);

    // Replay of the same live attemptId (PK conflict, order still pending):
    // same client_secret back, but the automation must NOT re-trigger.
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
    const res2 = await POST(makeReq());
    expect(res2.status).toBe(200);
    expect(sendCheckoutStartedEvent).toHaveBeenCalledTimes(1);
  });

  it('ignores a foreign Origin header for the abandoned-cart link and event_source_url', async () => {
    const { POST } = await import('./route');
    const res = await POST(
      new Request('http://localhost/api/checkout', {
        method: 'POST',
        headers: { Origin: 'https://phish.example', Cookie: 'ciok_consent=granted' },
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      }),
    );
    expect(res.status).toBe(200);
    expect(sendCheckoutStartedEvent).toHaveBeenCalledWith(
      expect.objectContaining({ origin: 'https://anna-ciok.studio' }),
    );
    expect(insertOrders).toHaveBeenCalledWith(
      expect.objectContaining({
        marketing: expect.objectContaining({ event_source_url: 'https://anna-ciok.studio/koszyk/return' }),
      }),
    );
  });

  it('keeps the request\'s own Origin (preview deploys, localhost)', async () => {
    const { POST } = await import('./route');
    const res = await POST(
      new Request('http://localhost/api/checkout', {
        method: 'POST',
        headers: { Origin: 'http://localhost', Cookie: 'ciok_consent=granted' },
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      }),
    );
    expect(res.status).toBe(200);
    expect(sendCheckoutStartedEvent).toHaveBeenCalledWith(expect.objectContaining({ origin: 'http://localhost' }));
    expect(insertOrders).toHaveBeenCalledWith(
      expect.objectContaining({
        marketing: expect.objectContaining({ event_source_url: 'http://localhost/koszyk/return' }),
      }),
    );
  });

  const DE_ADDRESS = {
    line1: 'Hauptstr. 1',
    line2: 'Hinterhaus',
    city: 'Berlin',
    post_code: '10115',
    country_code: 'DE',
  };
  const kurierDelivery = (address: Record<string, unknown> | null) => ({
    ok: true as const,
    delivery: {
      method: 'kurier',
      contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok', phone: null },
      target_point: null,
      address,
    },
  });
  const paczkomatDelivery = {
    ok: true as const,
    delivery: {
      method: 'paczkomat',
      contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok', phone: '+48123456789' },
      target_point: 'WAW01A',
      address: null,
    },
  };
  const GIFT_CARD_ITEM = { product_id: 'gc-500', unit_price: 50_000, giftCardTierId: 'gc-500' };
  const expectFulfilment = (type: 'pickup' | 'inpost' | 'giftcard') => {
    expect(insertOrders).toHaveBeenCalledWith(
      expect.objectContaining({ fulfilment_type: type }),
    );
    // Carrier orders record their destination and channel (Poland via ShipX
    // until the Spain cutover); pickup and gift cards ship nothing.
    expect(insertOrders).toHaveBeenCalledWith(
      expect.objectContaining(
        type === 'inpost'
          ? { delivery_country: 'PL', shipping_channel: 'inpost_shipx' }
          : { delivery_country: null, shipping_channel: null },
      ),
    );
    expect(createPaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: expect.objectContaining({ fulfilment_type: type }) }),
      expect.anything(),
    );
  };

  describe('fulfilment_type on insert (Finding 8)', () => {
    it("writes 'pickup' for an odbior ceramic order", async () => {
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody()),
        }),
      );
      expect(res.status).toBe(200);
      expectFulfilment('pickup');
    });

    it("writes 'inpost' for a ceramic kurier order", async () => {
      validateDelivery.mockReturnValueOnce(
        kurierDelivery({ ...DE_ADDRESS, country_code: 'PL' }) as unknown as ReturnType<typeof validateDelivery>,
      );
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ delivery_method: 'kurier' })),
        }),
      );
      expect(res.status).toBe(200);
      expectFulfilment('inpost');
    });

    it("writes 'inpost' for a ceramic paczkomat order", async () => {
      validateDelivery.mockReturnValueOnce(
        paczkomatDelivery as unknown as ReturnType<typeof validateDelivery>,
      );
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(
            makeCheckoutBody({
              delivery_method: 'paczkomat',
              target_point: 'WAW01A',
              contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok', phone: '+48123456789' },
            }),
          ),
        }),
      );
      expect(res.status).toBe(200);
      expectFulfilment('inpost');
    });

    it("writes 'giftcard' for a gift-card order (contact only, no delivery method)", async () => {
      validateCart.mockReturnValueOnce({
        ok: true,
        items: [GIFT_CARD_ITEM],
      } as unknown as ReturnType<typeof validateCart>);
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          // No delivery_method/address at all — gift-card checkout only needs a contact.
          body: JSON.stringify({ ids: [GIFT_CARD_ITEM.product_id], locale: 'pl', contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok' } }),
        }),
      );
      expect(res.status).toBe(200);
      expectFulfilment('giftcard');
      // Gift cards never touch piece_state (no reservation).
      expect(reserveRpc).not.toHaveBeenCalled();
    });
  });

  describe('destination country (Sendcloud lanes)', () => {
    const SPAIN_POINT = {
      id: '10544',
      code: 'ES009299',
      carrier: 'inpost_es',
      name: 'Locker Mercado',
      street: 'Calle Mayor',
      house_number: '1',
      post_code: '28013',
      city: 'Madrid',
      country: 'ES',
    };
    const spainDelivery = {
      ok: true as const,
      delivery: {
        method: 'paczkomat',
        contact: { email: 'ana@example.com', first_name: 'Ana', last_name: 'García', phone: '+34600100200' },
        country: 'ES',
        service_point_id: '10544',
      },
    };
    const spainBody = () =>
      makeCheckoutBody({
        delivery_method: 'paczkomat',
        delivery_country: 'ES',
        service_point_id: '10544',
        contact: spainDelivery.delivery.contact,
      });
    const post = async () => {
      const { POST } = await import('./route');
      return POST(new Request('http://localhost/api/checkout', { method: 'POST', body: JSON.stringify(spainBody()) }));
    };

    it('validates against the countries checkout offers', async () => {
      vi.stubEnv('CHECKOUT_COUNTRIES', 'PL,ES');
      try {
        await post();
        expect(validateDelivery).toHaveBeenCalledWith(expect.anything(), { countries: ['ES', 'PL'] });
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("re-reads the point from Sendcloud and records Spain, the Sendcloud channel and Sendcloud's description of the point", async () => {
      validateDelivery.mockReturnValueOnce(spainDelivery as unknown as ReturnType<typeof validateDelivery>);
      verifyCheckoutServicePoint.mockResolvedValueOnce({ ok: true, point: SPAIN_POINT });
      const res = await post();
      expect(res.status).toBe(200);
      expect(verifyCheckoutServicePoint).toHaveBeenCalledWith('10544', expect.objectContaining({ country: 'ES', sendcloudCarrier: 'inpost_es' }));
      expect(insertOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          delivery_country: 'ES',
          shipping_channel: 'sendcloud',
          delivery_point: SPAIN_POINT,
          inpost_target_point: 'ES009299',
          fulfilment_type: 'inpost',
          // Spain's locker zone (mock price list: 43 zł), not Poland's 20 zł.
          shipping: 4_300,
        }),
      );
    });

    it('refuses a point Sendcloud does not confirm, before reserving anything', async () => {
      validateDelivery.mockReturnValueOnce(spainDelivery as unknown as ReturnType<typeof validateDelivery>);
      verifyCheckoutServicePoint.mockResolvedValueOnce({ ok: false, reason: 'wrong_country' });
      const res = await post();
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_delivery_point' });
      expect(reserveRpc).not.toHaveBeenCalled();
      expect(createPaymentIntent).not.toHaveBeenCalled();
      expect(insertOrders).not.toHaveBeenCalled();
    });

    it('answers 503 when Sendcloud cannot be asked, so the buyer can retry', async () => {
      validateDelivery.mockReturnValueOnce(spainDelivery as unknown as ReturnType<typeof validateDelivery>);
      verifyCheckoutServicePoint.mockResolvedValueOnce({ ok: false, reason: 'unavailable' });
      const res = await post();
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: 'delivery_point_check_failed' });
      expect(reserveRpc).not.toHaveBeenCalled();
      expect(createPaymentIntent).not.toHaveBeenCalled();
    });

    it('never asks Sendcloud about a Polish (ShipX) order', async () => {
      validateDelivery.mockReturnValueOnce({
        ok: true as const,
        delivery: { ...paczkomatDelivery.delivery, country: 'PL' },
      } as unknown as ReturnType<typeof validateDelivery>);
      const res = await post();
      expect(res.status).toBe(200);
      expect(verifyCheckoutServicePoint).not.toHaveBeenCalled();
      expect(insertOrders).toHaveBeenCalledWith(
        expect.objectContaining({ delivery_country: 'PL', shipping_channel: 'inpost_shipx', delivery_point: null, inpost_target_point: 'WAW01A' }),
      );
    });
  });

  describe('gift-card checkout', () => {
    const giftCardCart = () =>
      validateCart.mockReturnValueOnce({
        ok: true,
        items: [GIFT_CARD_ITEM],
      } as unknown as ReturnType<typeof validateCart>);
    const post = async (body: Record<string, unknown> = {}) => {
      const { POST } = await import('./route');
      return POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify({
            ids: [GIFT_CARD_ITEM.product_id],
            locale: 'pl',
            contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok' },
            ...body,
          }),
        }),
      );
    };

    it('rejects a missing contact with invalid_contact (never calls validateDelivery)', async () => {
      giftCardCart();
      const res = await post({ contact: { email: 'anna@example.com' } });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_contact' });
      expect(validateDelivery).not.toHaveBeenCalled();
      expect(createPaymentIntent).not.toHaveBeenCalled();
    });

    it('charges the exact gift-card tier price with zero shipping', async () => {
      giftCardCart();
      const res = await post();
      expect(res.status).toBe(200);
      expect(createPaymentIntent).toHaveBeenCalledWith(
        expect.objectContaining({ amount: GIFT_CARD_ITEM.unit_price }),
        expect.anything(),
      );
      expect(insertOrders).toHaveBeenCalledWith(
        expect.objectContaining({ shipping: 0, subtotal: GIFT_CARD_ITEM.unit_price, total: GIFT_CARD_ITEM.unit_price }),
      );
    });

    // The discriminating version of the test above: 'odbior' is only a sentinel
    // for "no physical delivery" on a gift-card order, and as of the
    // /v1/shipping-rates cutover its price is operator-editable. Publish a
    // non-zero studio-pickup price in EVERY currency and the gift-card order
    // must still be charged exactly the tier price — zero shipping is a
    // property of the fulfilment type, never a value read from a price list.
    it('charges zero shipping even when the published odbior rate is non-zero', async () => {
      vi.stubEnv('CATALOG_SOURCE', 'db');
      loadShippingRatesFromDb.mockResolvedValueOnce({
        domestic: {
          pln: { paczkomat: 20, kurier: 30, odbior: 15 },
          eur: { paczkomat: 5, kurier: 10, odbior: 4 },
          gbp: { paczkomat: 5, kurier: 12, odbior: 3 },
        },
        international: (await import('@/lib/print-shipping')).DEFAULT_INTERNATIONAL_SHIPPING,
        lockers: DEFAULT_LOCKER_SHIPPING,
      });
      try {
        giftCardCart();
        const res = await post();
        expect(res.status).toBe(200);
        // 1500 grosze of studio pickup must NOT appear anywhere.
        expect(insertOrders).toHaveBeenCalledWith(
          expect.objectContaining({
            shipping: 0,
            subtotal: GIFT_CARD_ITEM.unit_price,
            total: GIFT_CARD_ITEM.unit_price,
          }),
        );
        expect(createPaymentIntent).toHaveBeenCalledWith(
          expect.objectContaining({ amount: GIFT_CARD_ITEM.unit_price }),
          expect.anything(),
        );
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('rejects a promo code on a gift-card cart (no arbitrage)', async () => {
      giftCardCart();
      const res = await post({ promo_code: 'WELCOME10' });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_promo', reason: 'wrong_track' });
      expect(fetchPromoByCode).not.toHaveBeenCalled();
      expect(createPaymentIntent).not.toHaveBeenCalled();
    });

    it('rejects a private-sale token on a gift-card cart', async () => {
      giftCardCart();
      const res = await post({ private_sale_token: 'some-token' });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'private_sale_giftcards_unsupported' });
    });

    it('stamps the gift-card metadata on the PaymentIntent', async () => {
      giftCardCart();
      const res = await post();
      expect(res.status).toBe(200);
      expect(createPaymentIntent).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({ has_gift_cards: '1', gift_card_tier: 'gc-500' }),
        }),
        expect.anything(),
      );
    });
  });

  describe('delivery + cart guards', () => {
    const post = async (body: Record<string, unknown> = {}, init: RequestInit = {}) => {
      const { POST } = await import('./route');
      return POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(makeCheckoutBody({ delivery_method: 'kurier', ...body })),
          ...init,
        }),
      );
    };

    it('ceramic + kurier to DE → 400 (ceramics are PL-only)', async () => {
      validateDelivery.mockReturnValueOnce(
        kurierDelivery(DE_ADDRESS) as unknown as ReturnType<typeof validateDelivery>,
      );
      const res = await post();
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_delivery' });
    });

    it('mixed cart → 400 mixed_cart from validateCart, before any reservation', async () => {
      validateCart.mockReturnValueOnce(
        { ok: false, reason: 'mixed_cart' } as unknown as ReturnType<typeof validateCart>,
      );
      const res = await post();
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'mixed_cart' });
      expect(reserveRpc).not.toHaveBeenCalled();
      expect(createPaymentIntent).not.toHaveBeenCalled();
    });
  });

  it('rolls back (cancels PI + releases pieces) on a genuine, non-23505 orders-insert failure', async () => {
    insertOrders.mockResolvedValueOnce({ error: { code: '23000', message: 'other failure' } });
    const { POST } = await import('./route');
    const req = new Request('http://localhost/api/checkout', {
      method: 'POST',
      body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
    });

    const res = await POST(req);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'order_persist_failed' });
    expect(cancelPaymentIntent).toHaveBeenCalledWith('pi_test');
    expect(releaseHold).toHaveBeenCalled();
    // The orders insert itself failed — there is no row to mark failed.
    expect(updateOrderStatus).not.toHaveBeenCalled();
  });

  it('marks the order failed after an order_items rollback so a retry cannot replay the canceled PI', async () => {
    const makeReq = () =>
      new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      });
    const { POST } = await import('./route');

    // First POST: orders row inserted, but the items insert fails → rollback.
    insertOrderItems.mockResolvedValueOnce({ error: { code: '23000', message: 'boom' } });
    const res1 = await POST(makeReq());
    expect(res1.status).toBe(500);
    expect(cancelPaymentIntent).toHaveBeenCalledWith('pi_test');
    // The zombie 'pending' row must be neutralized, or a retry would replay
    // the now-canceled PI's client_secret as a valid checkout.
    expect(updateOrderStatus).toHaveBeenCalledWith(
      { status: 'failed' },
      'id',
      VALID_ATTEMPT_ID,
    );

    // Retry with the same attemptId: PK conflict, and the row now reads
    // 'failed' (exactly what the rollback above wrote) → order_conflict,
    // never a 200 carrying the dead PI's client_secret.
    insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    selectOrderStatus.mockResolvedValueOnce({ data: { status: 'failed' }, error: null });
    const res2 = await POST(makeReq());
    expect(res2.status).toBe(409);
    expect(await res2.json()).toEqual({ error: 'order_conflict' });
  });

  it('logs (does not throw) when the rollback PI cancel itself fails', async () => {
    insertOrders.mockResolvedValueOnce({ error: { code: '23000', message: 'other failure' } });
    cancelPaymentIntent.mockRejectedValueOnce(new Error('stripe down'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { POST } = await import('./route');
      const req = new Request('http://localhost/api/checkout', {
        method: 'POST',
        body: JSON.stringify(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID })),
      });

      const res = await POST(req);
      expect(res.status).toBe(500);
      expect(errSpy).toHaveBeenCalledWith(
        expect.any(String),
        'pi_test',
        expect.any(Error),
      );
    } finally {
      errSpy.mockRestore();
    }
  });

  it('a stalled Supabase Auth refresh can never block checkout (bounded, degrades to anonymous)', async () => {
    // Auth configured + a session cookie whose expired/garbage token demands a
    // network refresh — while Supabase Auth "stalls": fetch hangs forever.
    // Rejections are the easy case (try/catch); the hang is what the checkout
    // refresh deadline exists for (PR #186 P1).
    cfEnv = {
      STRIPE_PAYMENT_METHOD_CONFIGURATION_ID: 'pmc_test_env',
      SUPABASE_URL: 'https://testref.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    };
    vi.stubGlobal('fetch', vi.fn(() => new Promise<never>(() => {})));
    try {
      const { POST } = await import('./route');
      // Structurally valid stored session (supabase-js validates the shape,
      // expires_at included) whose expiry forces the network refresh path.
      const staleSession = {
        access_token: 'not.a.jwt',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) - 120,
        refresh_token: 'rt_test',
        user: { id: 'u1' },
      };
      const cookieValue = `base64-${Buffer.from(JSON.stringify(staleSession)).toString('base64url')}`;

      const started = Date.now();
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          headers: { cookie: `sb-testref-auth-token=${cookieValue}` },
          body: JSON.stringify(makeCheckoutBody()),
        }),
      );

      // Normal persistence/response path reached, within the (shrunk) deadline
      // rather than hanging on the stalled auth call.
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ client_secret: 'cs_test', amounts: DEFAULT_AMOUNTS });
      expect(Date.now() - started).toBeLessThan(1500);
      // Session degraded to anonymous — the order is a guest order.
      expect(insertOrders).toHaveBeenCalledTimes(1);
      const inserted = (insertOrders.mock.calls[0] as unknown as [Record<string, unknown>])[0];
      expect(inserted).toMatchObject({ user_id: null });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  describe('promo codes', () => {
    const PROMO_ID = '11111111-2222-4333-8444-555555555555';
    const mkPromo = (overrides: Partial<PromoCode> = {}): PromoCode => ({
      id: PROMO_ID,
      code: 'WELCOME10',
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
    const post = async (body: Record<string, unknown>, init: RequestInit = {}) => {
      const { POST } = await import('./route');
      return POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify(body),
          ...init,
        }),
      );
    };

    it('applies a percent promo to a ceramic PLN cart: PI amount, orders row, metadata, response discount', async () => {
      fetchPromoByCode.mockResolvedValueOnce({ promo: mkPromo(), redemptionCount: 0 });
      const res = await post(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, promo_code: '  welcome10 ' }));
      expect(res.status).toBe(200);
      // subtotal 9000, 10% → 900 off; odbior shipping 0 → amount 8100.
      expect(await res.json()).toEqual({
        client_secret: 'cs_test',
        discount: 900,
        amounts: amountsWith({ discount: 900, total: 8_100 }),
      });
      expect(fetchPromoByCode).toHaveBeenCalledWith(expect.anything(), 'WELCOME10');
      expect(createPaymentIntent).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 8_100,
          metadata: expect.objectContaining({ promo_code: 'WELCOME10', promo_id: PROMO_ID }),
        }),
        expect.anything(),
      );
      expect(insertOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          promo_code: 'WELCOME10',
          discount: 900,
          subtotal: 9_000, // pre-discount
          shipping: 0,
          total: 8_100,
        }),
      );
      expect(claimPromoRpc).toHaveBeenCalledWith('claim_promo_redemption', {
        p_promo_id: PROMO_ID,
        p_order_id: VALID_ATTEMPT_ID,
      });
    });

    it('prints-only code on a ceramic cart → 400 wrong_track BEFORE any reservation', async () => {
      fetchPromoByCode.mockResolvedValueOnce({
        promo: mkPromo({ applies_to: 'prints' }),
        redemptionCount: 0,
      });
      const res = await post(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, promo_code: 'WELCOME10' }));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_promo', reason: 'wrong_track' });
      // Validation failure leaves no hold behind.
      expect(reserveRpc).not.toHaveBeenCalled();
      expect(createPaymentIntent).not.toHaveBeenCalled();
      expect(releaseHold).not.toHaveBeenCalled();
    });

    it.each([
      ['inactive', { active: false }],
      ['expired', { expires_at: '2020-01-01T00:00:00Z' }],
      ['not_started', { starts_at: '2999-01-01T00:00:00Z' }],
    ] as const)('%s code → 400 invalid_promo with matching reason', async (reason, overrides) => {
      fetchPromoByCode.mockResolvedValueOnce({ promo: mkPromo(overrides), redemptionCount: 0 });
      const res = await post(makeCheckoutBody({ promo_code: 'WELCOME10' }));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_promo', reason });
      expect(reserveRpc).not.toHaveBeenCalled();
      expect(createPaymentIntent).not.toHaveBeenCalled();
    });

    it('unknown code → 400 not_found', async () => {
      fetchPromoByCode.mockResolvedValueOnce({ promo: null, redemptionCount: 0 });
      const res = await post(makeCheckoutBody({ promo_code: 'NOPE99' }));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_promo', reason: 'not_found' });
    });

    it('malformed code → 400 not_found without hitting the DB', async () => {
      const res = await post(makeCheckoutBody({ promo_code: 'zażółć' }));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_promo', reason: 'not_found' });
      expect(fetchPromoByCode).not.toHaveBeenCalled();
    });

    it('exhausted at eligibility pre-check → 409 promo_exhausted before any reservation', async () => {
      fetchPromoByCode.mockResolvedValueOnce({
        promo: mkPromo({ max_redemptions: 5 }),
        redemptionCount: 5,
      });
      const res = await post(makeCheckoutBody({ promo_code: 'WELCOME10' }));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'promo_exhausted' });
      expect(reserveRpc).not.toHaveBeenCalled();
      expect(createPaymentIntent).not.toHaveBeenCalled();
    });

    it('claim RPC returns false → 409 promo_exhausted with FULL rollback (PI canceled, order failed, hold released)', async () => {
      fetchPromoByCode.mockResolvedValueOnce({ promo: mkPromo(), redemptionCount: 0 });
      claimPromoRpc.mockResolvedValueOnce({ data: false, error: null });
      const res = await post(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, promo_code: 'WELCOME10' }));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'promo_exhausted' });
      expect(cancelPaymentIntent).toHaveBeenCalledWith('pi_test');
      expect(updateOrderStatus).toHaveBeenCalledWith({ status: 'failed' }, 'id', VALID_ATTEMPT_ID);
      expect(releaseHold).toHaveBeenCalledWith(...RELEASE_OWN_HOLD);
    });

    it('claim RPC errors → 500 with the same full rollback', async () => {
      fetchPromoByCode.mockResolvedValueOnce({ promo: mkPromo(), redemptionCount: 0 });
      claimPromoRpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'db down' } });
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        const res = await post(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, promo_code: 'WELCOME10' }));
        expect(res.status).toBe(500);
        expect(await res.json()).toEqual({ error: 'promo_claim_failed' });
        expect(cancelPaymentIntent).toHaveBeenCalledWith('pi_test');
        expect(updateOrderStatus).toHaveBeenCalledWith({ status: 'failed' }, 'id', VALID_ATTEMPT_ID);
        expect(releaseHold).toHaveBeenCalledWith(...RELEASE_OWN_HOLD);
      } finally {
        errSpy.mockRestore();
      }
    });

    it('no promo_code → success JSON carries NO top-level discount field', async () => {
      const res = await post(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID }));
      expect(res.status).toBe(200);
      const json = await res.json();
      // `amounts` is unconditional — it IS the charge, and a summary that only
      // sometimes tracked the charge would be the desync all over again. The
      // top-level `discount` keeps its promo-only presence rule: the client
      // reads it to re-sync the promo preview and must not see a bare 0 where
      // no code was applied.
      expect(json).toEqual({ client_secret: 'cs_test', amounts: DEFAULT_AMOUNTS });
      expect(json).not.toHaveProperty('discount');
      expect(claimPromoRpc).not.toHaveBeenCalled();
      expect(fetchPromoByCode).not.toHaveBeenCalled();
    });

    it('replayed POST (23505, pending) with the same code re-claims re-entrantly and succeeds', async () => {
      fetchPromoByCode.mockResolvedValueOnce({ promo: mkPromo(), redemptionCount: 0 });
      insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
      selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
      const res = await post(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, promo_code: 'WELCOME10' }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        client_secret: 'cs_test',
        discount: 900,
        amounts: amountsWith({ discount: 900, total: 8_100 }),
      });
      // The claim RPC is re-entrant for the same order+promo — still called.
      expect(claimPromoRpc).toHaveBeenCalledWith('claim_promo_redemption', {
        p_promo_id: PROMO_ID,
        p_order_id: VALID_ATTEMPT_ID,
      });
      expect(cancelPaymentIntent).not.toHaveBeenCalled();
      expect(releaseHold).not.toHaveBeenCalled();
    });

    it('replayed POST with a claim RPC failure → 409 checkout_in_progress, NEVER cancels the (possibly buyer-held) PI', async () => {
      fetchPromoByCode.mockResolvedValueOnce({ promo: mkPromo(), redemptionCount: 0 });
      insertOrders.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
      selectOrderStatus.mockResolvedValueOnce({ data: { status: 'pending' }, error: null });
      claimPromoRpc.mockResolvedValueOnce({ data: false, error: null });
      const res = await post(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, promo_code: 'WELCOME10' }));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'checkout_in_progress' });
      expect(cancelPaymentIntent).not.toHaveBeenCalled();
      expect(updateOrderStatus).not.toHaveBeenCalledWith({ status: 'failed' }, 'id', VALID_ATTEMPT_ID);
      expect(releaseHold).not.toHaveBeenCalled();
    });

    it('Stripe-minimum clamp: 100% code + odbior lands the PI exactly on 200 gr', async () => {
      fetchPromoByCode.mockResolvedValueOnce({
        promo: mkPromo({ code: 'GRATIS', percent: 100 }),
        redemptionCount: 0,
      });
      const res = await post(makeCheckoutBody({ attemptId: VALID_ATTEMPT_ID, promo_code: 'GRATIS' }));
      expect(res.status).toBe(200);
      // subtotal 9000, shipping 0: max discount = 9000 + 0 - 200 = 8800.
      expect(await res.json()).toEqual({
        client_secret: 'cs_test',
        discount: 8_800,
        amounts: amountsWith({ discount: 8_800, total: 200 }),
      });
      expect(createPaymentIntent).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 200 }),
        expect.anything(),
      );
      expect(insertOrders).toHaveBeenCalledWith(
        expect.objectContaining({ discount: 8_800, subtotal: 9_000, total: 200 }),
      );
    });
  });

  // -------------------------------------------------------------------------
  // Priority 7's one-deploy cutover: BOTH shipping tracks priced from the
  // CMS-published tables, through the single getShippingRatesForCheckout()
  // read. These tests exist to prove the flip actually happened for each
  // branch — and, in the last one, that a failure moves both branches
  // together, which is the property the plan calls "never split across a
  // deploy boundary".
  // -------------------------------------------------------------------------
  describe('CMS-published shipping rates (one-deploy cutover)', () => {
    const PUBLISHED_DOMESTIC = {
      pln: { paczkomat: 24, kurier: 44, odbior: 0 },
      eur: { paczkomat: 6, kurier: 11, odbior: 0 },
      gbp: { paczkomat: 6, kurier: 13, odbior: 0 },
    };
    // Deliberately unlike PUBLISHED_DOMESTIC's paczkomat column: the locker
    // price must be read from the lockers zone table.
    const PUBLISHED_LOCKERS = {
      es: { pln: 47, eur: 12, gbp: 11 },
      west: { pln: 59, eur: 14, gbp: 12 },
      eu: { pln: 71, eur: 17, gbp: 15 },
    };

    const post = async (body: Record<string, unknown> = {}, init: RequestInit = {}) => {
      const { POST } = await import('./route');
      return POST(new Request('http://localhost/api/checkout', { method: 'POST', body: JSON.stringify(body), ...init }));
    };

    async function publishedRates(international?: Record<string, { framed: number; loose: number }>) {
      const { DEFAULT_INTERNATIONAL_SHIPPING } = await import('@/lib/print-shipping');
      return {
        domestic: PUBLISHED_DOMESTIC,
        international: { ...DEFAULT_INTERNATIONAL_SHIPPING, ...international },
        lockers: PUBLISHED_LOCKERS,
      };
    }

    it("paczkomat: charges Poland's published locker zone ('eu'), not the domestic paczkomat column", async () => {
      vi.stubEnv('CATALOG_SOURCE', 'db');
      loadShippingRatesFromDb.mockResolvedValueOnce(await publishedRates());
      validateDelivery.mockReturnValueOnce(paczkomatDelivery as unknown as ReturnType<typeof validateDelivery>);
      try {
        const res = await post(
          makeCheckoutBody({
            delivery_method: 'paczkomat',
            target_point: 'WAW01A',
            contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok', phone: '+48123456789' },
          }),
        );
        expect(res.status).toBe(200);
        // 71 zł from lockers.eu — not 24 zł (domestic paczkomat) nor 47 zł (Spain).
        expect(insertOrders).toHaveBeenCalledWith(expect.objectContaining({ shipping: 7_100 }));
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('domestic: charges the published PLN rate, not the hardcoded constant', async () => {
      vi.stubEnv('CATALOG_SOURCE', 'db');
      loadShippingRatesFromDb.mockResolvedValueOnce(await publishedRates());
      validateDelivery.mockReturnValueOnce(kurierDelivery(null) as unknown as ReturnType<typeof validateDelivery>);
      try {
        const res = await post(makeCheckoutBody({ delivery_method: 'kurier' }));
        expect(res.status).toBe(200);
        // 44 zł, not the constant's 30 zł.
        expect(insertOrders).toHaveBeenCalledWith(expect.objectContaining({ shipping: 4_400 }));
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('hands the client the PUBLISHED shipping/total, not the figures the cart would compute itself', async () => {
      vi.stubEnv('CATALOG_SOURCE', 'db');
      loadShippingRatesFromDb.mockResolvedValueOnce(await publishedRates());
      validateDelivery.mockReturnValueOnce(kurierDelivery(null) as unknown as ReturnType<typeof validateDelivery>);
      try {
        const res = await post(makeCheckoutBody({ delivery_method: 'kurier' }));
        expect(res.status).toBe(200);
        const { amounts } = (await res.json()) as { amounts: Record<string, unknown> };
        // Published kurier is 44 zł; the constant the cart prices from is 30 zł.
        expect(amounts).toEqual({
          currency: 'pln',
          subtotal: 9_000,
          shipping: 4_400,
          discount: 0,
          total: 13_400,
        });
        // The client-side estimate for the same cart, for contrast — this is
        // exactly the number the summary used to keep showing.
        expect(toMinor(shippingOfCurrency('pln', 'kurier'))).toBe(3_000);
        // And the response figures are the ones actually charged and persisted.
        expect(createPaymentIntent).toHaveBeenCalledWith(
          expect.objectContaining({ amount: 13_400, currency: 'pln' }),
          expect.anything(),
        );
        expect(insertOrders).toHaveBeenCalledWith(
          expect.objectContaining({ shipping: 4_400, total: 13_400, subtotal: 9_000 }),
        );
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('a failed read degrades to the code constants', async () => {
      vi.stubEnv('CATALOG_SOURCE', 'db');
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        loadShippingRatesFromDb.mockRejectedValueOnce(new Error('supabase down'));
        loadShippingRatesFromDb.mockRejectedValueOnce(new Error('supabase down'));

        validateDelivery.mockReturnValueOnce(kurierDelivery(null) as unknown as ReturnType<typeof validateDelivery>);
        expect((await post(makeCheckoutBody({ delivery_method: 'kurier' }))).status).toBe(200);
        // The SHIPPING_PLN constant, not PUBLISHED_DOMESTIC's 44.
        expect(insertOrders).toHaveBeenCalledWith(expect.objectContaining({ shipping: 3_000 }));

      } finally {
        errSpy.mockRestore();
        vi.unstubAllEnvs();
      }
    });
  });
  describe('free-shipping threshold', () => {
    // Mock price list: Poland's locker zone ('eu') is 20 zł, Spain's 43 zł.
    // Threshold 100 zł = 10 000 gr, measured on subtotal − promo discount.
    const lockerPl = () =>
      validateDelivery.mockReturnValueOnce(paczkomatDelivery as unknown as ReturnType<typeof validateDelivery>);
    const cartOf = (unitPrice: number) =>
      validateCart.mockReturnValueOnce({ ok: true as const, items: [{ product_id: 'k01', unit_price: unitPrice }] });
    const lockerBody = (overrides: Record<string, unknown> = {}) =>
      makeCheckoutBody({
        attemptId: VALID_ATTEMPT_ID,
        delivery_method: 'paczkomat',
        target_point: 'WAW01A',
        contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok', phone: '+48123456789' },
        ...overrides,
      });
    const post = async (body: Record<string, unknown>) => {
      const { POST } = await import('./route');
      return POST(new Request('http://localhost/api/checkout', { method: 'POST', body: JSON.stringify(body) }));
    };
    const percentPromo = (): PromoCode => ({
      id: '11111111-2222-4333-8444-555555555555',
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
    });

    beforeEach(() => {
      freeShippingThresholdValue = 100;
    });
    afterEach(() => {
      freeShippingThresholdValue = null;
    });

    it.each([
      ['just below', 9_999, 2_000],
      ['exactly at', 10_000, 0],
      ['above', 12_000, 0],
    ])('%s the threshold', async (_, subtotal, shipping) => {
      lockerPl();
      cartOf(subtotal);
      const res = await post(lockerBody());
      expect(res.status).toBe(200);
      const total = subtotal + shipping;
      expect((await res.json()).amounts).toEqual({ currency: 'pln', subtotal, shipping, discount: 0, total });
      expect(createPaymentIntent).toHaveBeenCalledWith(expect.objectContaining({ amount: total }), expect.anything());
      expect(insertOrders).toHaveBeenCalledWith(expect.objectContaining({ subtotal, shipping, total }));
    });

    it('a promo that pushes the cart below the threshold keeps shipping charged', async () => {
      lockerPl();
      cartOf(10_500); // −10% → 9 450 net < 10 000
      fetchPromoByCode.mockResolvedValueOnce({ promo: percentPromo(), redemptionCount: 0 });
      const res = await post(lockerBody({ promo_code: 'TEN' }));
      expect(res.status).toBe(200);
      expect((await res.json()).amounts).toEqual({ currency: 'pln', subtotal: 10_500, shipping: 2_000, discount: 1_050, total: 11_450 });
    });

    it('a promo with the net still above the threshold: free shipping, discount unchanged', async () => {
      lockerPl();
      cartOf(12_000); // −10% → 10 800 net ≥ 10 000
      fetchPromoByCode.mockResolvedValueOnce({ promo: percentPromo(), redemptionCount: 0 });
      const res = await post(lockerBody({ promo_code: 'TEN' }));
      expect(res.status).toBe(200);
      expect((await res.json()).amounts).toEqual({ currency: 'pln', subtotal: 12_000, shipping: 0, discount: 1_200, total: 10_800 });
      expect(insertOrders).toHaveBeenCalledWith(expect.objectContaining({ discount: 1_200, shipping: 0, total: 10_800 }));
    });

    it('one threshold for every zone: Spain (43 zł) is waived and charged at the same line as Poland', async () => {
      const spainDelivery = {
        ok: true as const,
        delivery: {
          method: 'paczkomat',
          contact: { email: 'ana@example.com', first_name: 'Ana', last_name: 'García', phone: '+34600100200' },
          country: 'ES',
          service_point_id: '10544',
        },
      };
      const point = { id: '10544', code: 'ES009299', carrier: 'inpost_es', name: 'Locker', street: 'Calle Mayor', house_number: '1', post_code: '28013', city: 'Madrid', country: 'ES' };
      const spainBody = makeCheckoutBody({
        delivery_method: 'paczkomat',
        delivery_country: 'ES',
        service_point_id: '10544',
        contact: spainDelivery.delivery.contact,
      });
      for (const [subtotal, shipping] of [[9_999, 4_300], [10_000, 0]] as const) {
        validateDelivery.mockReturnValueOnce(spainDelivery as unknown as ReturnType<typeof validateDelivery>);
        verifyCheckoutServicePoint.mockResolvedValueOnce({ ok: true, point });
        cartOf(subtotal);
        insertOrders.mockClear();
        expect((await post(spainBody)).status).toBe(200);
        expect(insertOrders).toHaveBeenCalledWith(expect.objectContaining({ delivery_country: 'ES', subtotal, shipping }));
      }
    });

    it('a private-sale checkout is priced by the same rule', async () => {
      lockerPl();
      cartOf(10_000);
      loadActivePrivateSale.mockResolvedValueOnce({ id: 'ps_1', product_ids: ['k01'] });
      const res = await post(lockerBody({ private_sale_token: 'tok_abc' }));
      expect(res.status).toBe(200);
      expect(insertOrders).toHaveBeenCalledWith(
        expect.objectContaining({ private_sale_id: 'ps_1', subtotal: 10_000, shipping: 0, total: 10_000 }),
      );
    });

    it('a gift-card-balance checkout is priced by the same rule (the balance never lowers the measured amount)', async () => {
      for (const [subtotal, shipping] of [[9_999, 2_000], [10_000, 0]] as const) {
        lockerPl();
        cartOf(subtotal);
        checkoutWithGiftCard.mockClear();
        const res = await post(lockerBody({ gift_card_code: 'GIFT-ABC' }));
        expect(res.status).toBe(200);
        expect(checkoutWithGiftCard).toHaveBeenCalledWith(
          expect.objectContaining({ order: expect.objectContaining({ subtotal, shipping, total: subtotal + shipping }) }),
        );
      }
    });

    it('gift-card carts keep zero shipping whatever the threshold', async () => {
      freeShippingThresholdValue = 1_000_000;
      validateCart.mockReturnValueOnce({ ok: true, items: [GIFT_CARD_ITEM] } as unknown as ReturnType<typeof validateCart>);
      const { POST } = await import('./route');
      const res = await POST(
        new Request('http://localhost/api/checkout', {
          method: 'POST',
          body: JSON.stringify({ ids: [GIFT_CARD_ITEM.product_id], locale: 'pl', contact: { email: 'anna@example.com', first_name: 'Anna', last_name: 'Ciok' } }),
        }),
      );
      expect(res.status).toBe(200);
      expect(insertOrders).toHaveBeenCalledWith(expect.objectContaining({ shipping: 0, total: 50_000 }));
    });
  });
});
