import { describe, expect, it } from 'vitest';
import { buildOrderSheet } from './order-sheet';

const base = {
  id: '11111111-2222-3333-4444-555555555555',
  created_at: '2026-11-30T10:00:00Z',
  items: [{ product_id: 'k01', unit_price: 18000, variant: null }],
  receiver_first_name: 'Anna',
  receiver_last_name: 'Kowalska',
  receiver_phone: '+48 600 100 200',
  shipping_address: null,
  delivery_method: 'paczkomat',
  inpost_target_point: 'KRA010',
  delivery_point: null,
};

describe('buildOrderSheet', () => {
  it('lists the pieces with photos and the locker code + bare parcel size', () => {
    const sheet = buildOrderSheet(base);
    expect(sheet.items).toHaveLength(1);
    expect(sheet.items[0].id).toBe('k01');
    expect(sheet.items[0].image).toMatch(/\.webp$/);
    expect(sheet.recipientName).toBe('Anna Kowalska');
    expect(sheet.phone).toBe('+48 600 100 200');
    expect(sheet.address).toBeNull();
    expect(sheet.pointCode).toBe('KRA010');
    expect(sheet.pointDetails).toBeNull();
    expect(sheet.parcel).toBe('B');
    expect(sheet.parcelNeedsReview).toBe(false);
  });

  it('reads a Sendcloud point code and its address from delivery_point', () => {
    const sheet = buildOrderSheet({
      ...base,
      inpost_target_point: null,
      delivery_point: {
        id: '10423',
        code: 'ES28013',
        name: 'Locker Mercado',
        street: 'Calle Mayor',
        house_number: '1',
        post_code: '28013',
        city: 'Madrid',
        country: 'ES',
      },
    });
    expect(sheet.pointCode).toBe('ES28013');
    expect(sheet.pointDetails).toBe('Locker Mercado, Calle Mayor 1, 28013 Madrid, ES');
  });

  it('falls back to the Sendcloud point id when the point has no carrier code', () => {
    const sheet = buildOrderSheet({ ...base, inpost_target_point: null, delivery_point: { id: '10423' } });
    expect(sheet.pointCode).toBe('10423');
    expect(sheet.pointDetails).toBeNull();
  });

  it('shows the courier address when the order has one', () => {
    const sheet = buildOrderSheet({
      ...base,
      delivery_method: 'kurier',
      inpost_target_point: null,
      shipping_address: { line1: 'ul. Długa 5', city: 'Kraków', post_code: '30-001', country_code: 'PL' },
    });
    expect(sheet.address).toBe('ul. Długa 5, 30-001 Kraków, PL');
    expect(sheet.pointCode).toBeNull();
    expect(sheet.parcel).toBe('B');
  });

  it('has no parcel size for studio pickup', () => {
    const sheet = buildOrderSheet({ ...base, delivery_method: 'odbior', inpost_target_point: null });
    expect(sheet.parcel).toBeNull();
    expect(sheet.parcelNeedsReview).toBe(false);
  });

  it('flags the parcel for review when a piece cannot be sized', () => {
    const sheet = buildOrderSheet({
      ...base,
      items: [...base.items, { product_id: 'zz99', unit_price: 1000, variant: null }],
    });
    expect(sheet.items.map((i) => i.label)).toContain('zz99');
    expect(sheet.parcelNeedsReview).toBe(true);
  });

  it('leaves missing recipient fields empty instead of blank strings', () => {
    const sheet = buildOrderSheet({ ...base, receiver_first_name: ' ', receiver_last_name: null, receiver_phone: '' });
    expect(sheet.recipientName).toBeNull();
    expect(sheet.phone).toBeNull();
  });
});
