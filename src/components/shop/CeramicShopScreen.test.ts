import { describe, expect, it } from 'vitest';
import { registryProducts, VISIBLE_CATEGORY_ORDER } from '@/lib/products';
import { ARCHIVE_PICK_COUNT, pickArchivePieces, summariseCeramicShop } from './CeramicShopScreen';

const onSale = (ids: string[]) =>
  registryProducts().map((p) => ({ ...p, onlineAvailable: ids.includes(p.id), sold: !ids.includes(p.id) }));

const visibleCount = () =>
  registryProducts().filter((p) => VISIBLE_CATEGORY_ORDER.includes(p.category)).length;

describe('summariseCeramicShop', () => {
  it('lists only purchasable pieces, in family order', () => {
    const plate = registryProducts().find((p) => p.category === 'talerze-duze')!.id;
    // Given out of family order — the result follows VISIBLE_CATEGORY_ORDER.
    const { available } = summariseCeramicShop(onSale([plate, 'k01']));
    expect(available.map((p) => p.id)).toEqual(['k01', plate]);
  });

  it('summarises every visible family with its cover, total and on-sale count', () => {
    const products = onSale(['k01']);
    const { families } = summariseCeramicShop(products);
    expect(families.map((f) => f.slug)).toEqual(
      VISIBLE_CATEGORY_ORDER.filter((slug) => products.some((p) => p.category === slug)),
    );
    const kubki = families.find((f) => f.slug === 'kubki')!;
    expect(kubki.total).toBe(products.filter((p) => p.category === 'kubki').length);
    expect(kubki.available).toBe(1);
    expect(kubki.cover).toBe(products.find((p) => p.category === 'kubki')!.image);
  });

  it('returns no available pieces when everything is sold (the empty state)', () => {
    const { available, families } = summariseCeramicShop(onSale([]));
    expect(available).toEqual([]);
    expect(families.every((f) => f.available === 0)).toBe(true);
  });

  it('lists every piece that cannot be bought now separately, in family order', () => {
    const kubki = registryProducts().filter((p) => p.category === 'kubki').map((p) => p.id);
    const plate = registryProducts().find((p) => p.category === 'talerze-duze')!.id;
    // A reserved mug: neither sold nor purchasable (checkout holds it for 15 min).
    const products = onSale([kubki[0], kubki[2]]).map((p) =>
      p.id === kubki[2] ? { ...p, onlineAvailable: false, saleState: 'reserved' as const } : p,
    );
    const { available, unavailable } = summariseCeramicShop(products);
    expect(available.map((p) => p.id)).toEqual([kubki[0]]);
    const ids = unavailable.map((p) => p.id);
    // Everything listed is still on the page, exactly once.
    expect(ids).toHaveLength(visibleCount() - 1);
    expect(ids).not.toContain(kubki[0]);
    // kubki first (family order), the reserved mug in its original position;
    // the plate (sold) is listed in its own family's block.
    expect(ids.slice(0, kubki.length - 1)).toEqual(kubki.filter((id) => id !== kubki[0]));
    expect(ids).toContain(plate);
  });

  it('keeps every piece on the page when everything is sold', () => {
    const { available, unavailable } = summariseCeramicShop(onSale([]));
    expect(available).toEqual([]);
    expect(unavailable).toHaveLength(visibleCount());
  });
});

describe('summariseCeramicShop — family filter (/sklep?rodzina=)', () => {
  const mugs = () => registryProducts().filter((p) => p.category === 'kubki');

  it('narrows both the available and the unavailable section to that family', () => {
    const mugIds = mugs().map((p) => p.id);
    const products = onSale([mugIds[0]]);
    const { available, unavailable } = summariseCeramicShop(products, 'kubki');

    expect(available.map((p) => p.id)).toEqual([mugIds[0]]);
    expect(unavailable.map((p) => p.id)).toEqual(mugIds.slice(1));
    // Nothing from another family leaks into either section.
    expect([...available, ...unavailable].every((p) => p.category === 'kubki')).toBe(true);
  });

  it('keeps the family summaries complete so the family cards and chips stay unfiltered', () => {
    const products = onSale(['k01']);
    expect(summariseCeramicShop(products, 'kubki').families).toEqual(
      summariseCeramicShop(products).families,
    );
  });

  it('counts only the chosen family, for the available heading', () => {
    const mugIds = mugs().map((p) => p.id);
    const plate = registryProducts().find((p) => p.category === 'talerze-duze')!.id;
    const products = onSale([mugIds[0], mugIds[1], plate]);
    const filtered = summariseCeramicShop(products, 'kubki').available;
    const wholeShop = summariseCeramicShop(products).available;
    expect(filtered.map((p) => p.id)).toEqual([mugIds[0], mugIds[1]]);
    // The heading count is the family's own count, not the whole shop's.
    expect(filtered).toHaveLength(2);
    expect(wholeShop.length).toBeGreaterThan(filtered.length);
  });

  it('returns an empty available list for a valid family with nothing on sale', () => {
    const { available, unavailable, families } = summariseCeramicShop(onSale([]), 'kubki');
    expect(available).toEqual([]);
    expect(unavailable.length).toBe(mugs().length);
    expect(unavailable.every((p) => p.category === 'kubki')).toBe(true);
    expect(families.some((f) => f.slug === 'kubki')).toBe(true);
  });

  it('treats null as no filter (the full shop)', () => {
    const products = onSale(['k01']);
    expect(summariseCeramicShop(products, null)).toEqual(summariseCeramicShop(products));
  });
});

describe('pickArchivePieces (/sklep between drops)', () => {
  // Every piece in an ended drop, half of them sold; one piece still "current".
  const archive = () =>
    registryProducts().map((p, i) => ({
      ...p,
      dropTier: i === 0 ? ('current' as const) : ('archive' as const),
      sold: i % 2 === 0,
    }));

  it('picks up to 12 ended-drop pieces, never a current one', () => {
    const picked = pickArchivePieces(archive(), '2026-12-13');
    expect(picked).toHaveLength(ARCHIVE_PICK_COUNT);
    expect(picked.every((p) => p.dropTier === 'archive')).toBe(true);
    expect(new Set(picked.map((p) => p.id)).size).toBe(ARCHIVE_PICK_COUNT);
  });

  it('keeps the same pick all day and changes it the next day', () => {
    const ids = (day: string) => pickArchivePieces(archive(), day).map((p) => p.id);
    expect(ids('2026-12-13')).toEqual(ids('2026-12-13'));
    expect(ids('2026-12-14')).not.toEqual(ids('2026-12-13'));
  });

  it('never offers a cart: unsold pieces get the showroom badge, sold ones keep theirs', () => {
    for (const p of pickArchivePieces(archive(), '2026-12-13')) {
      expect(p.sold || p.showroom).toBe(true);
      if (p.sold) expect(p.showroom).toBeFalsy();
    }
  });

  it('is empty when there is no ended drop', () => {
    expect(pickArchivePieces(registryProducts().map((p) => ({ ...p, dropTier: 'current' as const })))).toEqual([]);
  });
});
