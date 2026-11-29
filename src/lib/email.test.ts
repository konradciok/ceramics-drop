import { afterEach, describe, it, expect, vi } from 'vitest';
import { EMAIL, EMAIL_FROM } from './email-addresses';

// M-27 sender-level tests need a Workers env for the getCloudflareContext()-
// based senders; the pure build* functions below never touch it.
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({
    env: { RESEND_API_KEY: 're_test_key', STUDIO_NOTIFY_EMAIL: 'studio@test.example' },
  }),
}));

import {
  emailLabelToStudio,
  emailNewOrderToStudio,
  emailOrderConfirmationToCustomer,
  buildDisputeCreatedAlertEmail,
  buildLabelToStudioEmail,
  buildNewOrderToStudioEmail,
  buildOrderConfirmationEmail,
  buildRefundFailedAlertEmail,
  buildReturnLabelEmail,
  buildShippingConfirmation,
  buildShowroomInterestEmail,
  buildGiftCardDeliveryEmail,
  deliveryPointText,
  type CustomerShippingOrder,
  type LabelEmailOrder,
  type OrderConfirmationOrder,
  type ReturnLabelOrder,
} from './email';

describe('transactional FROM address', () => {
  it('uses one Resend FROM for all transactional mail', () => {
    expect(EMAIL_FROM).toBe(`${EMAIL.shopFromDisplay} <${EMAIL.shopFrom}>`);
  });
});

// ── M-27: Resend Idempotency-Key on claim-based sends ────────────────────────
//
// sendEmailOnceWithClaim retries a send up to 3× after claiming; a Resend
// timeout on an accepted request + a local retry would double-send without a
// provider-side key. Resend dedupes an Idempotency-Key for 24 h.
describe('Resend Idempotency-Key (M-27)', () => {
  type FetchInit = { headers: Record<string, string>; body: string };
  const fetchMock = vi.fn<(url: string, init?: FetchInit) => Promise<{
    ok: boolean;
    json: () => Promise<{ id: string }>;
    text: () => Promise<string>;
  }>>(async () => ({
    ok: true,
    json: async () => ({ id: 'em_1' }),
    text: async () => '',
  }));

  function headersOfLastCall(): Record<string, string> {
    const init = fetchMock.mock.calls.at(-1)?.[1];
    if (!init) throw new Error('fetch was not called');
    return init.headers;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockClear();
  });

  const studioOrder = {
    id: 'o1',
    email: 'buyer@example.com',
    total: 10000,
    currency: 'pln',
    delivery_method: 'paczkomat',
    receiver_first_name: 'Ann',
    receiver_last_name: 'K',
    inpost_target_point: 'WAW01',
    items: [],
  };

  it('sendResendHtml path (studio new-order): sends Idempotency-Key when a claim key is passed', async () => {
    vi.stubGlobal('fetch', fetchMock);

    await emailNewOrderToStudio({ order: studioOrder, idempotencyKey: 'studio-new-order/o1' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(headersOfLastCall()['Idempotency-Key']).toBe('studio-new-order/o1');
  });

  it('sendResendHtml path: omits the header when no key is passed', async () => {
    vi.stubGlobal('fetch', fetchMock);

    await emailNewOrderToStudio({ order: studioOrder });

    expect(headersOfLastCall()).not.toHaveProperty('Idempotency-Key');
  });

  it('order confirmation: sends Idempotency-Key when a claim key is passed', async () => {
    vi.stubGlobal('fetch', fetchMock);

    await emailOrderConfirmationToCustomer({
      order: { id: 'o1', email: 'buyer@example.com', receiver_first_name: 'Ann' },
      locale: 'pl',
      idempotencyKey: 'order-confirmation/o1',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(headersOfLastCall()['Idempotency-Key']).toBe('order-confirmation/o1');
  });

  it('order confirmation: omits the header when no key is passed (e.g. the admin manual re-send)', async () => {
    vi.stubGlobal('fetch', fetchMock);

    await emailOrderConfirmationToCustomer({
      order: { id: 'o1', email: 'buyer@example.com', receiver_first_name: 'Ann' },
      locale: 'pl',
    });

    expect(headersOfLastCall()).not.toHaveProperty('Idempotency-Key');
  });

  function bodyOfLastCall(): Record<string, unknown> {
    const init = fetchMock.mock.calls.at(-1)?.[1];
    if (!init) throw new Error('fetch was not called');
    return JSON.parse(init.body) as Record<string, unknown>;
  }

  // CERAMICS-DROP-37: Resend caps each template variable at 2,000 characters,
  // and a locker order's confirmation body is ~3,600 — so every email goes out
  // as inline HTML, never as a template variable.
  it('order confirmation: a body over 2,000 characters goes out as inline HTML, not a template variable', async () => {
    vi.stubGlobal('fetch', fetchMock);
    const order: OrderConfirmationOrder = {
      id: 'o1',
      email: 'buyer@example.com',
      receiver_first_name: 'Ann',
      delivery_method: 'paczkomat',
      delivery_country: 'PL',
      inpost_target_point: 'KRA010M',
      delivery_point: {
        id: '1', code: 'KRA010M', name: 'Paczkomat KRA010M', street: 'ul. Długa',
        house_number: '12', post_code: '31-147', city: 'Kraków', country: 'PL',
      },
      payment: { total: 32000, currency: 'pln', gift_card_amount: 0 },
    };
    expect(buildOrderConfirmationEmail({ order, locale: 'pl' }).mainContent.length).toBeGreaterThan(2000);

    await emailOrderConfirmationToCustomer({ order, locale: 'pl' });

    const body = bodyOfLastCall();
    expect(body).not.toHaveProperty('template');
    expect(body.html).toEqual(expect.stringContaining('<!DOCTYPE html>'));
    expect(body.html).toEqual(expect.stringContaining('Paczkomat KRA010M, ul. Długa 12, 31-147 Kraków, PL'));
    expect(body.html).not.toEqual(expect.stringContaining('{{{MAIN_CONTENT}}}'));
  });

  it('label to studio: inline HTML with the PDF attached', async () => {
    vi.stubGlobal('fetch', fetchMock);

    await emailLabelToStudio({ order: labelOrder, labelPdf: new Uint8Array([37, 80, 68, 70]).buffer });

    const body = bodyOfLastCall();
    expect(body).not.toHaveProperty('template');
    expect(body.html).toEqual(expect.stringContaining('620000000012345678'));
    expect(body.attachments).toEqual([{ filename: 'etykieta-ord-label-1.pdf', content: 'JVBERg==' }]);
  });

  it("customer-supplied '$&' is inserted literally, not as a replacement pattern", async () => {
    vi.stubGlobal('fetch', fetchMock);

    await emailOrderConfirmationToCustomer({
      order: { id: 'o1', email: 'buyer@example.com', receiver_first_name: 'A$&B' },
      locale: 'pl',
    });

    expect(bodyOfLastCall().html).toEqual(expect.stringContaining('A$&amp;B'));
  });
});

const labelOrder: LabelEmailOrder = {
  id: 'ord-label-1',
  delivery_method: 'paczkomat',
  inpost_tracking_number: '620000000012345678',
  inpost_target_point: 'KRA010',
  receiver_first_name: 'Anna',
  receiver_last_name: 'Ciok',
};

describe('buildLabelToStudioEmail — subject', () => {
  it('prefixes subject with [Etykieta] for studio inbox filters', () => {
    const { subject } = buildLabelToStudioEmail({ order: labelOrder });
    expect(subject).toBe('[Etykieta] Etykieta InPost — zamówienie ord-label-1');
  });
});

describe('buildNewOrderToStudioEmail', () => {
  const newOrder = {
    id: 'ord-9',
    email: 'buyer@example.com',
    total: 10500,
    currency: 'pln',
    delivery_method: 'paczkomat',
    receiver_first_name: 'Jan',
    receiver_last_name: 'Kowalski',
    inpost_target_point: 'WAW01A',
    items: [
      { product_id: 'kubek-1', unit_price: 9000 },
      { product_id: 'miska-2', unit_price: 1500 },
    ],
  };
  it('includes order id, customer, items, delivery method and total', () => {
    const { subject, html } = buildNewOrderToStudioEmail({ order: newOrder });
    expect(subject).toContain('ord-9');
    expect(html).toContain('ord-9');
    expect(html).toContain('buyer@example.com');
    expect(html).toContain('kubek-1');
    expect(html).toContain('Paczkomat');
    expect(html).toContain('105.00');
  });

  it('renders a historical print line with its variant label and snapshotted SKU', () => {
    const printOrder = {
      ...newOrder,
      delivery_method: 'kurier',
      inpost_target_point: null,
      items: [
        {
          product_id: 'fap01',
          unit_price: 42000,
          variant: {
            size: '50x70' as const,
            framed: true,
            mount: false,
            frameColour: 'black' as const,
            prodigiSku: 'GLOBAL-CFP-20X28',
          },
        },
      ],
    };
    const { html } = buildNewOrderToStudioEmail({ order: printOrder });
    expect(html).toContain('fap01');
    expect(html).toContain('50×70 cm');
    expect(html).toContain('czarna'); // frame colour, PL studio copy
    expect(html).toContain('GLOBAL-CFP-20X28');
  });

  it('renders a Rabat row with the promo code only when the order carries a discount', () => {
    const discounted = buildNewOrderToStudioEmail({
      order: { ...newOrder, promo_code: 'WELCOME10', discount: 900, total: 9600 },
    });
    expect(discounted.html).toContain('Rabat');
    expect(discounted.html).toContain('WELCOME10');
    expect(discounted.html).toContain('-9.00'); // discount rendered negative, major units
    expect(discounted.html).toContain('96.00'); // total stays the charged amount

    const plain = buildNewOrderToStudioEmail({ order: newOrder });
    expect(plain.html).not.toContain('Rabat');
  });
});

describe('buildRefundFailedAlertEmail', () => {
  it('prefixes subject with [Zwrot], names the order, and lists refund id + reason', () => {
    const { subject, mainContent } = buildRefundFailedAlertEmail({
      orderId: 'ord-refund-1',
      refundId: 're_123',
      failureReason: 'expired_or_canceled_card',
    });
    expect(subject).toBe('[Zwrot] Zwrot nie dotarł do klienta — ord-refund-1');
    expect(mainContent).toContain('re_123');
    expect(mainContent).toContain('expired_or_canceled_card');
  });

  it('falls back to the refund id in the subject when no order matched', () => {
    const { subject, mainContent } = buildRefundFailedAlertEmail({
      orderId: null,
      refundId: 're_456',
      failureReason: null,
    });
    expect(subject).toBe('[Zwrot] Zwrot nie dotarł do klienta — re_456');
    expect(mainContent).toContain('(nie znaleziono)');
    expect(mainContent).toContain('(brak)');
  });
});

describe('studio alerts for another app on the shared Stripe account', () => {
  it('names the workshop booking instead of a missing order', () => {
    const otherApp = { app: 'workshops', ref: 'ACW-AAAA-BBBB' };
    const refund = buildRefundFailedAlertEmail({ orderId: null, otherApp, refundId: 're_9', failureReason: null });
    expect(refund.subject).toBe('[Zwrot] Zwrot nie dotarł do klienta — ACW-AAAA-BBBB');
    expect(refund.mainContent).toContain('Rezerwacja');
    expect(refund.mainContent).toContain('Warsztaty (workshops.anna-ciok.studio) — ACW-AAAA-BBBB');
    expect(refund.mainContent).not.toContain('(nie znaleziono)');

    const dispute = buildDisputeCreatedAlertEmail({
      orderId: null,
      otherApp,
      disputeId: 'dp_9',
      amount: 6500,
      currency: 'eur',
      reason: null,
      evidenceDueBy: null,
    });
    expect(dispute.subject).toBe('[Spór] Nowy spór Stripe — odpowiedz do (brak) — ACW-AAAA-BBBB');
    expect(dispute.mainContent).toContain('Warsztaty (workshops.anna-ciok.studio) — ACW-AAAA-BBBB');
  });
});

describe('buildDisputeCreatedAlertEmail', () => {
  it('is deadline-bearing: surfaces evidence_details.due_by in the subject and body (L-6)', () => {
    const { subject, mainContent } = buildDisputeCreatedAlertEmail({
      orderId: 'ord-dispute-1',
      disputeId: 'dp_123',
      amount: 13900,
      currency: 'pln',
      reason: 'fraudulent',
      evidenceDueBy: 1767139200, // 2025-12-31T00:00:00Z
    });
    expect(subject).toBe('[Spór] Nowy spór Stripe — odpowiedz do 2025-12-31 — ord-dispute-1');
    expect(mainContent).toContain('2025-12-31');
    expect(mainContent).toContain('dp_123');
    expect(mainContent).toContain('139.00 PLN');
    expect(mainContent).toContain('fraudulent');
  });

  it('degrades cleanly with no order match and no due_by', () => {
    const { subject, mainContent } = buildDisputeCreatedAlertEmail({
      orderId: null,
      disputeId: 'dp_456',
      amount: 5000,
      currency: 'eur',
      reason: null,
      evidenceDueBy: null,
    });
    expect(subject).toContain('dp_456');
    expect(mainContent).toContain('(nie znaleziono)');
    expect(mainContent).toContain('(brak)');
  });
});

describe('buildShowroomInterestEmail', () => {
  it('includes product id, email, locale and message', () => {
    const { subject, html } = buildShowroomInterestEmail({
      interest: {
        productId: 'k01',
        email: 'fan@example.com',
        message: 'Love this glaze',
        consentMarketing: true,
        locale: 'en',
      },
    });
    expect(subject).toContain('k01');
    expect(html).toContain('k01');
    expect(html).toContain('fan@example.com');
    expect(html).toContain('Love this glaze');
    expect(html).toContain('Tak'); // consent yes
  });

  it('escapes HTML in the customer message', () => {
    const { html } = buildShowroomInterestEmail({
      interest: {
        productId: 'k01',
        email: 'x@example.com',
        message: '<script>alert(1)</script>',
        consentMarketing: false,
        locale: 'pl',
      },
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('Nie'); // consent no
  });
});

const baseOrder: CustomerShippingOrder = {
  id: 'ord-abc',
  email: 'buyer@example.com',
  delivery_method: 'paczkomat',
  receiver_first_name: 'Anna',
  inpost_tracking_number: '620000000012345678',
  inpost_target_point: 'KRA010',
};

describe('buildShippingConfirmation — subject localisation', () => {
  it('returns Polish subject for pl', () => {
    const { subject } = buildShippingConfirmation({ order: baseOrder, locale: 'pl' });
    expect(subject).toBe('Twoje zamówienie zostało wysłane');
  });

  it('returns English subject for en', () => {
    const { subject } = buildShippingConfirmation({ order: baseOrder, locale: 'en' });
    expect(subject).toBe('Your order has been shipped');
  });

  it('returns Spanish subject for es', () => {
    const { subject } = buildShippingConfirmation({ order: baseOrder, locale: 'es' });
    expect(subject).toBe('Tu pedido ha sido enviado');
  });

  it('returns German subject for de', () => {
    const { subject } = buildShippingConfirmation({ order: baseOrder, locale: 'de' });
    expect(subject).toBe('Deine Bestellung wurde versandt');
  });

  it('falls back to Polish for an unknown locale', () => {
    const { subject } = buildShippingConfirmation({ order: baseOrder, locale: 'xx' });
    expect(subject).toBe('Twoje zamówienie zostało wysłane');
  });
});

describe('buildShippingConfirmation — tracking number', () => {
  it('includes the tracking number in html when present', () => {
    const { html } = buildShippingConfirmation({ order: baseOrder, locale: 'pl' });
    expect(html).toContain('620000000012345678');
  });

  it('includes the inpost tracking URL when a tracking number is present', () => {
    const { html } = buildShippingConfirmation({ order: baseOrder, locale: 'pl' });
    expect(html).toContain('inpost.pl/sledzenie-przesylek?number=');
    expect(html).toContain(encodeURIComponent('620000000012345678'));
  });

  it('omits the tracking URL when tracking number is null', () => {
    const noTracking: CustomerShippingOrder = { ...baseOrder, inpost_tracking_number: null };
    const { html } = buildShippingConfirmation({ order: noTracking, locale: 'pl' });
    expect(html).not.toContain('inpost.pl/sledzenie-przesylek');
  });
});

describe('buildShippingConfirmation — HTML escaping', () => {
  it('escapes HTML special chars in receiver_first_name', () => {
    const xssOrder: CustomerShippingOrder = {
      ...baseOrder,
      receiver_first_name: '<b>x',
    };
    const { html } = buildShippingConfirmation({ order: xssOrder, locale: 'pl' });
    expect(html).not.toContain('<b>x');
    expect(html).toContain('&lt;b&gt;x');
  });
});

describe('buildShippingConfirmation — paczkomat line', () => {
  it('includes the locker code for paczkomat method with a target_point', () => {
    const { html } = buildShippingConfirmation({ order: baseOrder, locale: 'pl' });
    expect(html).toContain('KRA010');
  });

  it('omits the paczkomat line for kurier method', () => {
    const kurierOrder: CustomerShippingOrder = {
      ...baseOrder,
      delivery_method: 'kurier',
      inpost_target_point: null,
    };
    const { html } = buildShippingConfirmation({ order: kurierOrder, locale: 'pl' });
    // Should not contain the paczkomat label
    expect(html).not.toContain('Paczkomat');
  });

  it('omits the paczkomat line when target_point is null even for paczkomat method', () => {
    const noPoint: CustomerShippingOrder = { ...baseOrder, inpost_target_point: null };
    const { html } = buildShippingConfirmation({ order: noPoint, locale: 'pl' });
    expect(html).not.toContain('Paczkomat:');
  });
});

describe('buildShippingConfirmation — returns link', () => {
  it('includes a returns link with the order id', () => {
    const { html } = buildShippingConfirmation({ order: { ...baseOrder, id: 'abc-123' }, locale: 'pl' });
    expect(html).toContain('/zwrot?order=abc-123');
  });
  it('prefixes the locale for non-default locales', () => {
    const { html } = buildShippingConfirmation({ order: { ...baseOrder, id: 'abc-123' }, locale: 'en' });
    expect(html).toContain('/en/zwrot?order=abc-123');
  });
});

const returnOrder: ReturnLabelOrder = {
  id: 'ord-ret-1',
  email: 'buyer@example.com',
  receiver_first_name: 'Anna',
};

describe('buildReturnLabelEmail — subject localisation', () => {
  it('returns Polish subject with order id for pl', () => {
    const { subject } = buildReturnLabelEmail({ order: returnOrder, locale: 'pl' });
    expect(subject).toBe('Etykieta zwrotna — zamówienie ord-ret-1');
  });

  it('returns English subject for en', () => {
    const { subject } = buildReturnLabelEmail({ order: returnOrder, locale: 'en' });
    expect(subject).toBe('Return label — order ord-ret-1');
  });

  it('returns German subject for de', () => {
    const { subject } = buildReturnLabelEmail({ order: returnOrder, locale: 'de' });
    expect(subject).toBe('Rücksendeetikett — Bestellung ord-ret-1');
  });

  it('falls back to Polish for an unknown locale', () => {
    const { subject } = buildReturnLabelEmail({ order: returnOrder, locale: 'xx' });
    expect(subject).toBe('Etykieta zwrotna — zamówienie ord-ret-1');
  });
});

describe('buildReturnLabelEmail — HTML escaping', () => {
  it('escapes HTML special chars in receiver_first_name', () => {
    const { html } = buildReturnLabelEmail({
      order: { ...returnOrder, receiver_first_name: '<script>' },
      locale: 'pl',
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });
});

const confirmOrder: OrderConfirmationOrder = {
  id: 'ord-confirm-1',
  email: 'buyer@example.com',
  receiver_first_name: 'Anna',
};

describe('buildOrderConfirmationEmail — subject localisation', () => {
  it('returns Polish subject for pl', () => {
    const { subject } = buildOrderConfirmationEmail({ order: confirmOrder, locale: 'pl' });
    expect(subject).toBe('Zamówienie przyjęte — Anna Ciok Ceramics');
  });

  it('returns English subject for en', () => {
    const { subject } = buildOrderConfirmationEmail({ order: confirmOrder, locale: 'en' });
    expect(subject).toBe('Order confirmed — Anna Ciok Ceramics');
  });

  it('returns Spanish subject for es', () => {
    const { subject } = buildOrderConfirmationEmail({ order: confirmOrder, locale: 'es' });
    expect(subject).toBe('Pedido confirmado — Anna Ciok Ceramics');
  });

  it('returns German subject for de', () => {
    const { subject } = buildOrderConfirmationEmail({ order: confirmOrder, locale: 'de' });
    expect(subject).toBe('Bestellung bestätigt — Anna Ciok Ceramics');
  });

  it('falls back to Polish for an unknown locale', () => {
    const { subject } = buildOrderConfirmationEmail({ order: confirmOrder, locale: 'xx' });
    expect(subject).toBe('Zamówienie przyjęte — Anna Ciok Ceramics');
  });
});

describe('buildOrderConfirmationEmail — greeting', () => {
  it('includes the first name in the greeting when present', () => {
    const { html } = buildOrderConfirmationEmail({ order: confirmOrder, locale: 'pl' });
    expect(html).toContain('Cześć Anna');
  });

  it('uses a generic greeting when first name is null', () => {
    const noName: OrderConfirmationOrder = { ...confirmOrder, receiver_first_name: null };
    const { html } = buildOrderConfirmationEmail({ order: noName, locale: 'pl' });
    expect(html).toContain('Cześć,');
    expect(html).not.toContain('Cześć null');
  });
});

describe('buildOrderConfirmationEmail — delivery copy consistency', () => {
  const locales = ['pl', 'en', 'es', 'de'] as const;
  // Owner-confirmed term (approved 2026-11-25 for the international launch): fulfilment
  // within 2 business days, delivery within 4 in Spain and 7 elsewhere.
  const TERM: Record<(typeof locales)[number], RegExp> = {
    pl: /do 2 dni roboczych\. Dostawa trwa do 4 dni roboczych w Hiszpanii i do 7 dni roboczych/,
    en: /within 2 business days\. Delivery takes up to 4 business days in Spain and up to 7 business days/,
    es: /máximo de 2 días laborables\. La entrega tarda hasta 4 días laborables en España y hasta 7 días laborables/,
    de: /innerhalb von 2 Werktagen bearbeitet\. Die Lieferung dauert in Spanien bis zu 4 Werktage, in den anderen Ländern bis zu 7 Werktage/,
  };
  const SUPERSEDED_RANGE = /\b(?:1\s?(?:[–-]|a)\s?3|2\s?(?:[–-]|a)\s?5|5\s?(?:[–-]|a)\s?10)\s?(?:dni|days|business|working|días|Tage|Werktage)/i;

  it.each(locales)('states the confirmed fulfilment and delivery term (%s)', (locale) => {
    const { html } = buildOrderConfirmationEmail({ order: confirmOrder, locale });
    expect(html).toMatch(TERM[locale]);
  });

  it.each(locales)('is evergreen: no month-specific dates and no superseded ranges (%s)', (locale) => {
    const { html } = buildOrderConfirmationEmail({ order: confirmOrder, locale });
    expect(html).not.toMatch(/lipc|July|julio|\bJuli\b/i);
    expect(html).not.toMatch(SUPERSEDED_RANGE);
  });
});

describe('buildOrderConfirmationEmail — pickup point', () => {
  const madrid = {
    id: '10544', code: 'ES009299', carrier: 'inpost_es', name: 'Locker Mercado',
    street: 'Calle Mayor', house_number: '1', post_code: '28013', city: 'Madrid', country: 'ES',
  };

  it('formats a stored point as name, street, town and country, else the bare code', () => {
    expect(deliveryPointText(madrid, 'ES009299')).toBe('Locker Mercado, Calle Mayor 1, 28013 Madrid, ES');
    expect(deliveryPointText(null, ' KRA010 ')).toBe('KRA010');
    expect(deliveryPointText(null, null)).toBeNull();
  });

  it('shows the chosen point, without the Polish 48 h line, for a Spanish locker order', () => {
    const { html } = buildOrderConfirmationEmail({
      order: { ...confirmOrder, delivery_method: 'paczkomat', delivery_country: 'ES', delivery_point: madrid, inpost_target_point: 'ES009299' },
      locale: 'es',
    });
    expect(html).toContain('Punto de recogida');
    expect(html).toContain('Locker Mercado, Calle Mayor 1, 28013 Madrid, ES');
    expect(html).not.toContain('48 horas');
  });

  it("adds Poland's 48 h pickup window for a Polish locker order", () => {
    const { html } = buildOrderConfirmationEmail({
      order: { ...confirmOrder, delivery_method: 'paczkomat', delivery_country: 'PL', inpost_target_point: 'KRA010' },
      locale: 'pl',
    });
    expect(html).toContain('KRA010');
    expect(html).toContain('48 godzin');
  });

  it('shows no point row when the order carries no delivery details', () => {
    const { html } = buildOrderConfirmationEmail({ order: confirmOrder, locale: 'pl' });
    expect(html).not.toContain('Punkt odbioru');
  });
});

describe('buildOrderConfirmationEmail — HTML escaping', () => {
  it('escapes HTML special chars in receiver_first_name', () => {
    const xssOrder: OrderConfirmationOrder = { ...confirmOrder, receiver_first_name: '<b>x' };
    const { html } = buildOrderConfirmationEmail({ order: xssOrder, locale: 'pl' });
    expect(html).not.toContain('<b>x');
    expect(html).toContain('&lt;b&gt;x');
  });
});

describe('buildGiftCardDeliveryEmail', () => {
  const gcOrder = { id: 'order-gc-1', email: 'buyer@example.com', receiver_first_name: 'Anna' };

  it('includes the amount and code, and localises the subject', () => {
    const { subject, html } = buildGiftCardDeliveryEmail({
      order: gcOrder,
      amountLabel: '500 zł',
      code: 'GIFT-7K3P9QRT',
      locale: 'pl',
    });
    expect(subject).toContain('500 zł');
    expect(html).toContain('500 zł');
    expect(html).toContain('GIFT-7K3P9QRT');
    expect(html).toContain('Cześć Anna');
  });

  it('localises for en/es/de', () => {
    for (const locale of ['en', 'es', 'de']) {
      const { subject } = buildGiftCardDeliveryEmail({
        order: gcOrder,
        amountLabel: '120 €',
        code: 'GIFT-ABCDEFGH',
        locale,
      });
      expect(subject).toContain('120 €');
    }
  });

  it('escapes HTML special chars in the code and name', () => {
    const xssOrder = { ...gcOrder, receiver_first_name: '<b>x' };
    const { html } = buildGiftCardDeliveryEmail({
      order: xssOrder,
      amountLabel: '200 zł',
      code: '<script>alert(1)</script>',
      locale: 'pl',
    });
    expect(html).not.toContain('<b>x');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('falls back to a generic greeting with no name', () => {
    const noName = { ...gcOrder, receiver_first_name: null };
    const { html } = buildGiftCardDeliveryEmail({ order: noName, amountLabel: '200 zł', code: 'GIFT-X', locale: 'pl' });
    expect(html).toContain('Cześć,');
  });
});
