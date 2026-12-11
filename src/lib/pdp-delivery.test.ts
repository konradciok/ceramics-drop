import { afterEach, describe, it, expect, vi } from 'vitest';
import type { Currency } from './currency';

// The threshold seam (src/lib/free-shipping.ts); unset unless a test sets it.
const threshold = vi.hoisted(() => ({ value: {} as Partial<Record<Currency, number>> }));
vi.mock('./free-shipping', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./free-shipping')>();
  return { ...actual, freeShippingThreshold: (c: Currency) => threshold.value[c] ?? null };
});

const { pdpDeliveryQuote } = await import('./pdp-delivery');
import { CODE_SHIPPING_RATES, type ShippingRatesBundle } from './shipping-rates/last-known-good';
import type { LockerShippingRates } from './pricing';

// A published table that differs from the code defaults, so a quote read from
// the constants instead would fail.
const SHIPPING: ShippingRatesBundle = {
  ...CODE_SHIPPING_RATES,
  lockers: { es: { pln: 47, eur: 12, gbp: 11 }, west: { pln: 59, eur: 14, gbp: 12 }, eu: { pln: 71, eur: 17, gbp: 15 } } as LockerShippingRates,
};
const COUNTRIES = ['ES', 'PT', 'FR', 'DE', 'PL'] as const;
const OFF = { courierEnabled: false, pickupEnabled: false };

describe('pdpDeliveryQuote', () => {
  it("names the visitor's country with its published locker price when the country is known", () => {
    const q = pdpDeliveryQuote({ item: 95, currency: 'pln', shipping: SHIPPING, countries: COUNTRIES, visitor: { country: 'PL', known: true }, ...OFF });
    expect(q.rows).toEqual([{ kind: 'locker-country', country: 'PL', price: 71 }]);
    expect(q.total).toBe(95 + 71);
    expect(q.exact).toBe(true);
    expect(q.transitDays).toBe(7);

    const es = pdpDeliveryQuote({ item: 25, currency: 'eur', shipping: SHIPPING, countries: COUNTRIES, visitor: { country: 'ES', known: true }, ...OFF });
    expect(es.rows).toEqual([{ kind: 'locker-country', country: 'ES', price: 12 }]);
    expect(es.total).toBe(37);
    expect(es.transitDays).toBe(4);
  });

  it('lists every zone, cheapest-first as checkout orders them, when the country is a guess', () => {
    const q = pdpDeliveryQuote({ item: 22, currency: 'gbp', shipping: SHIPPING, countries: COUNTRIES, visitor: { country: 'ES', known: false }, ...OFF });
    expect(q.rows).toEqual([
      { kind: 'locker-zone', zone: 'es', multiZone: true, price: 11 },
      { kind: 'locker-zone', zone: 'west', multiZone: true, price: 12 },
      { kind: 'locker-zone', zone: 'eu', multiZone: true, price: 15 },
    ]);
    expect(q.total).toBe(22 + 11);
    expect(q.exact).toBe(false);
    expect(q.transitDays).toBeNull();
  });

  it('keeps one plain locker row when checkout offers a single zone', () => {
    const q = pdpDeliveryQuote({ item: 95, currency: 'pln', shipping: SHIPPING, countries: ['PL', 'DE'], visitor: { country: 'PL', known: false }, ...OFF });
    expect(q.rows).toEqual([{ kind: 'locker-zone', zone: 'eu', multiZone: false, price: 71 }]);
  });

  it('is only an estimate while courier or studio pickup are on offer', () => {
    const q = pdpDeliveryQuote({ item: 95, currency: 'pln', shipping: SHIPPING, countries: COUNTRIES, visitor: { country: 'PL', known: true }, courierEnabled: true, pickupEnabled: true });
    expect(q.rows.map((r) => r.kind)).toEqual(['pickup', 'locker-country', 'courier']);
    expect(q.exact).toBe(false);
  });

  describe('free-shipping threshold', () => {
    afterEach(() => {
      threshold.value = {};
    });

    it('is not free without a threshold', () => {
      const q = pdpDeliveryQuote({ item: 379, currency: 'pln', shipping: SHIPPING, countries: COUNTRIES, visitor: { country: 'PL', known: true }, ...OFF });
      expect(q.freeShipping).toBe(false);
      expect(q.total).toBe(379 + 71);
    });

    it('a piece below the threshold keeps every delivery price', () => {
      threshold.value = { pln: 500 };
      const q = pdpDeliveryQuote({ item: 379, currency: 'pln', shipping: SHIPPING, countries: COUNTRIES, visitor: { country: 'PL', known: true }, ...OFF });
      expect(q.freeShipping).toBe(false);
      expect(q.rows).toEqual([{ kind: 'locker-country', country: 'PL', price: 71 }]);
      expect(q.total).toBe(379 + 71);
    });

    it('a piece that reaches the threshold alone shows every row at 0 and the item as the total', () => {
      threshold.value = { eur: 88 };
      const known = pdpDeliveryQuote({ item: 88, currency: 'eur', shipping: SHIPPING, countries: COUNTRIES, visitor: { country: 'DE', known: true }, courierEnabled: true, pickupEnabled: true });
      expect(known.freeShipping).toBe(true);
      expect(known.rows.map((r) => r.price)).toEqual([0, 0, 0]);
      expect(known.total).toBe(88);

      const guessed = pdpDeliveryQuote({ item: 88, currency: 'eur', shipping: SHIPPING, countries: COUNTRIES, visitor: { country: 'ES', known: false }, ...OFF });
      expect(guessed.rows).toEqual([
        { kind: 'locker-zone', zone: 'es', multiZone: true, price: 0 },
        { kind: 'locker-zone', zone: 'west', multiZone: true, price: 0 },
        { kind: 'locker-zone', zone: 'eu', multiZone: true, price: 0 },
      ]);
      expect(guessed.total).toBe(88);
    });

    it("uses the display currency's own threshold", () => {
      threshold.value = { pln: 300 };
      const q = pdpDeliveryQuote({ item: 75, currency: 'gbp', shipping: SHIPPING, countries: COUNTRIES, visitor: { country: 'PL', known: true }, ...OFF });
      expect(q.freeShipping).toBe(false);
      expect(q.total).toBe(75 + 15);
    });
  });
});
