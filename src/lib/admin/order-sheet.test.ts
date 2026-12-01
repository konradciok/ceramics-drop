import { describe, expect, it } from 'vitest';
import { registryProductById } from '@/lib/products';
import type { Product } from '@/lib/types';
import { buildOrderSheet, ceramicLineIds, isDigitalGiftCardOrder } from './order-sheet';

const base = {
  id: '11111111-2222-3333-4444-555555555555',
  created_at: '2026-11-30T10:00:00Z',
  items: [{ product_id: 'k01', unit_price: 18000, variant: null }],
  receiver_first_name: 'Anna',
  receiver_last_name: 'Kowalska',
  receiver_phone: '+48 600 100 200',
  shipping_address: null,
  delivery_method: 'paczkomat',
  fulfilment_type: 'inpost',
  inpost_target_point: 'KRA010',
  delivery_point: null,
};

describe('buildOrderSheet', () => {
  it('lists the pieces with photos and the locker code + bare parcel size', () => {
    const sheet = buildOrderSheet(base);
    expect(sheet.items).toHaveLength(1);
    expect(sheet.items[0].id).toBe('k01');
    expect(sheet.items[0].image).toBe(registryProductById('k01')!.image);
    expect(sheet.digital).toBe(false);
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

  it('takes names and photos from the published catalogue, incl. CMS-only pieces', () => {
    const k01 = registryProductById('k01')!;
    const catalog = new Map<string, Product>([
      ['k01', { ...k01, image: '/api/media/products/k01-new.webp' }],
      ['k99', { ...k01, id: 'k99', num: '99', title: 'Kubek świąteczny', image: '/api/media/products/k99.webp' }],
    ]);
    const sheet = buildOrderSheet(
      { ...base, items: [...base.items, { product_id: 'k99', unit_price: 18000, variant: null }] },
      catalog,
    );
    expect(sheet.items[0].image).toBe('/api/media/products/k01-new.webp');
    expect(sheet.items[1]).toEqual({ id: 'k99', label: 'Kubek świąteczny', image: '/api/media/products/k99.webp' });
  });

  it('falls back to the code registry when the catalogue does not have the piece', () => {
    const sheet = buildOrderSheet(base, new Map());
    expect(sheet.items[0].label).toMatch(/^Kubek Nº/);
    expect(sheet.items[0].image).toBe(registryProductById('k01')!.image);
  });

  it('treats a gift-card order as e-mail delivery, not studio pickup', () => {
    const sheet = buildOrderSheet({
      ...base,
      delivery_method: 'odbior',
      fulfilment_type: 'giftcard',
      inpost_target_point: null,
      items: [{ product_id: 'gc-200', unit_price: 20000, variant: { kind: 'giftcard', tierId: 'gc-200' } }],
    });
    expect(sheet.digital).toBe(true);
    expect(sheet.items[0]).toEqual({ id: 'gc-200', label: 'Karta podarunkowa 200 zł', image: null });
    expect(sheet.parcel).toBeNull();
    expect(sheet.pointCode).toBeNull();
  });

  it('keeps a real ceramic pickup order printable', () => {
    const pickup = { ...base, delivery_method: 'odbior', fulfilment_type: 'pickup', inpost_target_point: null };
    expect(isDigitalGiftCardOrder(pickup)).toBe(false);
    expect(buildOrderSheet(pickup).digital).toBe(false);
    expect(buildOrderSheet(pickup).items[0].label).toMatch(/^Kubek Nº/);
  });

  it('detects gift-card orders by their lines when fulfilment_type is missing', () => {
    const items = [{ product_id: 'gc-500', unit_price: 50000, variant: { kind: 'giftcard', tierId: 'gc-500' } }];
    expect(isDigitalGiftCardOrder({ items, fulfilment_type: null })).toBe(true);
    expect(isDigitalGiftCardOrder({ items: [], fulfilment_type: null })).toBe(false);
  });

  it('resolves only ceramic lines against the catalogue', () => {
    expect(
      ceramicLineIds({
        items: [
          { product_id: 'k01', unit_price: 1, variant: null },
          { product_id: 'gc-200', unit_price: 1, variant: { kind: 'giftcard', tierId: 'gc-200' } },
        ],
      }),
    ).toEqual(['k01']);
  });
});
