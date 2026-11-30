import { describe, expect, it } from 'vitest';
import {
  CART_ADDONS_MAX,
  cartAddOnCandidates,
  cartAddOnsAllowed,
  pickCartAddOns,
  type PickCartAddOnsOptions,
} from './cart-addons';
import { MAX_CERAMIC_PIECES_PER_ORDER } from './cart-limits';
import type { CategorySlug, Product } from './types';

function piece(id: string, category: CategorySlug, price: number, extra: Partial<Product> = {}): Product {
  return {
    id,
    category,
    num: id.slice(1),
    image: `/uploads/${id}.webp`,
    price,
    measure: '10 cm',
    sold: false,
    onlineAvailable: true,
    dropId: 'drop-2',
    noteIndex: 0,
    ...extra,
  };
}

const plnPrice = (p: Product) => p.price;

function opts(over: Partial<PickCartAddOnsOptions> & { available?: Product[] } = {}): PickCartAddOnsOptions {
  const { available, ...rest } = over;
  return {
    cartIds: new Set(),
    cartFamilies: new Set(),
    availableIds: new Set((available ?? []).map((p) => p.id)),
    priceOf: plnPrice,
    ...rest,
  };
}

const ids = (ps: Product[]) => ps.map((p) => p.id);

describe('pickCartAddOns', () => {
  it('returns nothing for no candidates', () => {
    expect(pickCartAddOns([], opts())).toEqual([]);
  });

  it('excludes cart ids and anything not in availableIds', () => {
    const a = piece('k01', 'kubki', 95);
    const b = piece('w01', 'wazony', 239);
    const c = piece('t01', 'talerzyki', 69);
    const picked = pickCartAddOns([a, b, c], opts({
      cartIds: new Set(['k01']),
      availableIds: new Set(['k01', 'w01']),
    }));
    expect(ids(picked)).toEqual(['w01']);
  });

  it('shows at most one piece per family, the cheapest', () => {
    const cands = [piece('k02', 'kubki', 95), piece('k01', 'kubki', 89), piece('w01', 'wazony', 239)];
    expect(ids(pickCartAddOns(cands, opts({ available: cands })))).toEqual(['k01', 'w01']);
  });

  it('ranks families not yet in the cart before families that are', () => {
    const cands = [piece('k01', 'kubki', 69), piece('w01', 'wazony', 239), piece('t01', 'talerzyki', 119)];
    const picked = pickCartAddOns(cands, opts({ available: cands, cartFamilies: new Set<CategorySlug>(['kubki']) }));
    expect(ids(picked)).toEqual(['t01', 'w01', 'k01']);
  });

  it('counts a cart family even when none of its candidates is the piece in the cart', () => {
    // The cart holds k04, which is not among the candidates: kubki still ranks last.
    const cands = [piece('k01', 'kubki', 69), piece('w01', 'wazony', 239)];
    const picked = pickCartAddOns(cands, opts({
      available: cands,
      cartIds: new Set(['k04']),
      cartFamilies: new Set<CategorySlug>(['kubki']),
    }));
    expect(ids(picked)).toEqual(['w01', 'k01']);
  });

  it('ignores gift-card tokens in the cart ids (they carry no family)', () => {
    const cands = [piece('k01', 'kubki', 69), piece('w01', 'wazony', 239)];
    const picked = pickCartAddOns(cands, opts({ available: cands, cartIds: new Set(['giftcard:gc-200']) }));
    expect(ids(picked)).toEqual(['k01', 'w01']);
  });

  it('keeps catalogue order on price ties', () => {
    const cands = [piece('w01', 'wazony', 100), piece('k01', 'kubki', 100), piece('t01', 'talerzyki', 100)];
    expect(ids(pickCartAddOns(cands, opts({ available: cands })))).toEqual(['w01', 'k01', 't01']);
  });

  it(`shows at most ${CART_ADDONS_MAX} by default and respects max`, () => {
    const cands = [
      piece('k01', 'kubki', 69),
      piece('w01', 'wazony', 79),
      piece('t01', 'talerzyki', 89),
      piece('d01', 'duze-michy', 99),
    ];
    expect(pickCartAddOns(cands, opts({ available: cands }))).toHaveLength(CART_ADDONS_MAX);
    expect(ids(pickCartAddOns(cands, opts({ available: cands, max: 1 })))).toEqual(['k01']);
    expect(pickCartAddOns(cands, opts({ available: cands, max: 0 }))).toEqual([]);
  });

  it('with a threshold: gap-closing pieces cheapest first, then the rest dearest first', () => {
    const cands = [
      piece('k01', 'kubki', 50),
      piece('w01', 'wazony', 120),
      piece('t01', 'talerzyki', 80),
      piece('d01', 'duze-michy', 100),
      piece('m01', 'miski-falowane', 30),
    ];
    const picked = pickCartAddOns(cands, opts({ available: cands, remaining: 90, max: 5 }));
    expect(ids(picked)).toEqual(['d01', 'w01', 't01', 'k01', 'm01']);
  });

  it('with a threshold: a dearer piece of a family closes the gap and comes first', () => {
    const family = [
      piece('k01', 'kubki', 10),
      piece('k02', 'kubki', 20),
      piece('k03', 'kubki', 30),
      piece('k04', 'kubki', 100),
    ];
    const cands = cartAddOnCandidates(family);
    expect(ids(cands)).toContain('k04');
    expect(ids(pickCartAddOns(cands, opts({ available: family, remaining: 90 })))).toEqual(['k04']);
  });

  it('remaining <= 0 behaves as no threshold', () => {
    const cands = [piece('w01', 'wazony', 239), piece('k01', 'kubki', 69)];
    const none = ids(pickCartAddOns(cands, opts({ available: cands })));
    expect(ids(pickCartAddOns(cands, opts({ available: cands, remaining: 0 })))).toEqual(none);
    expect(ids(pickCartAddOns(cands, opts({ available: cands, remaining: -5 })))).toEqual(none);
    expect(none).toEqual(['k01', 'w01']);
  });

  it('compares prices in the given currency', () => {
    // PLN says the mug is cheaper; the EUR overrides say the vase is.
    const mug = piece('k01', 'kubki', 69, { priceEur: 30 });
    const vase = piece('w01', 'wazony', 99, { priceEur: 20 });
    const cands = [mug, vase];
    expect(ids(pickCartAddOns(cands, opts({ available: cands })))).toEqual(['k01', 'w01']);
    const eur = (p: Product) => p.priceEur ?? p.price;
    expect(ids(pickCartAddOns(cands, opts({ available: cands, priceOf: eur })))).toEqual(['w01', 'k01']);
  });

  it('still offers a same-price sibling when the first one is in the cart or gone', () => {
    const a = piece('w01', 'wazony', 100);
    const b = piece('w02', 'wazony', 100);
    const cands = cartAddOnCandidates([a, b]);
    expect(ids(pickCartAddOns(cands, opts({ available: cands, cartIds: new Set(['w01']) })))).toEqual(['w02']);
    expect(ids(pickCartAddOns(cands, opts({ availableIds: new Set(['w02']) })))).toEqual(['w02']);
  });
});

describe('cartAddOnCandidates', () => {
  it('keeps up to 3 per (family, price) in catalogue order', () => {
    const available = [
      piece('k01', 'kubki', 95),
      piece('k02', 'kubki', 95),
      piece('w01', 'wazony', 239),
      piece('k03', 'kubki', 95),
      piece('k04', 'kubki', 95),
      piece('k05', 'kubki', 120),
      piece('w02', 'wazony', 239),
    ];
    expect(ids(cartAddOnCandidates(available))).toEqual(['k01', 'k02', 'w01', 'k03', 'k05', 'w02']);
  });

  it('keeps a piece equal in PLN but cheaper in EUR or GBP (per-piece overrides)', () => {
    // Four mugs at 100 zł; the fourth is the cheapest in EUR, the third in GBP.
    const available = [
      piece('k01', 'kubki', 100, { priceEur: 40 }),
      piece('k02', 'kubki', 100, { priceEur: 40 }),
      piece('k03', 'kubki', 100, { priceEur: 40, priceGbp: 9 }),
      piece('k04', 'kubki', 100, { priceEur: 10 }),
    ];
    const cands = cartAddOnCandidates(available);
    expect(ids(cands)).toEqual(['k01', 'k02', 'k03', 'k04']);
    const eur = (p: Product) => p.priceEur ?? p.price;
    expect(ids(pickCartAddOns(cands, opts({ available, priceOf: eur })))).toEqual(['k04']);
  });

  it('still caps pieces equal in every currency', () => {
    const same = { priceEur: 40, priceGbp: 35 };
    const available = ['k01', 'k02', 'k03', 'k04'].map((id) => piece(id, 'kubki', 100, same));
    expect(ids(cartAddOnCandidates(available))).toEqual(['k01', 'k02', 'k03']);
  });

  it('honours a custom per-price limit', () => {
    const available = [piece('k01', 'kubki', 95), piece('k02', 'kubki', 95)];
    expect(ids(cartAddOnCandidates(available, 1))).toEqual(['k01']);
  });

  it('returns nothing for nothing', () => {
    expect(cartAddOnCandidates([])).toEqual([]);
  });
});

describe('cartAddOnsAllowed', () => {
  it('is false for an empty cart', () => {
    expect(cartAddOnsAllowed([])).toBe(false);
  });

  it('is true for a ceramic cart under the cap', () => {
    expect(cartAddOnsAllowed(['k01'])).toBe(true);
  });

  it('is false with a gift card alone or mixed with ceramics', () => {
    expect(cartAddOnsAllowed(['giftcard:gc-200'])).toBe(false);
    expect(cartAddOnsAllowed(['k01', 'giftcard:gc-200'])).toBe(false);
  });

  it('is false at the per-order piece cap', () => {
    const full = Array.from({ length: MAX_CERAMIC_PIECES_PER_ORDER }, (_, i) => `k${i}`);
    expect(cartAddOnsAllowed(full.slice(0, -1))).toBe(true);
    expect(cartAddOnsAllowed(full)).toBe(false);
  });
});
