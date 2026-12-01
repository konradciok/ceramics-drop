import { describe, expect, it } from 'vitest';
import {
  FREE_SHIPPING_THRESHOLD,
  freeShippingProgress,
  freeShippingThreshold,
  merchandiseToFreeShipping,
  qualifiesForFreeShipping,
  shippingAfterThreshold,
  thresholdToMinor,
} from './free-shipping';

describe('FREE_SHIPPING_THRESHOLD', () => {
  // Owner decision D1 (2026-12-01). The terms and /dostawa-i-zwroty quote
  // these values: a change here is a copy change too.
  it("holds the owner's values", () => {
    expect(FREE_SHIPPING_THRESHOLD).toEqual({ pln: 500, eur: 120, gbp: 110 });
    expect(freeShippingThreshold('pln')).toBe(500);
    expect(freeShippingThreshold('eur')).toBe(120);
    expect(freeShippingThreshold('gbp')).toBe(110);
  });
});

describe('thresholdToMinor', () => {
  it('converts whole major units to minor units and keeps null', () => {
    expect(thresholdToMinor(500)).toBe(50_000);
    expect(thresholdToMinor(null)).toBeNull();
  });
});

describe('qualifiesForFreeShipping', () => {
  it('never qualifies without a threshold', () => {
    expect(qualifiesForFreeShipping(1_000_000, null)).toBe(false);
  });

  it('qualifies at and above the threshold, not below', () => {
    expect(qualifiesForFreeShipping(499.99, 500)).toBe(false);
    expect(qualifiesForFreeShipping(500, 500)).toBe(true);
    expect(qualifiesForFreeShipping(501, 500)).toBe(true);
  });
});

describe('shippingAfterThreshold', () => {
  it('keeps the base fee below the threshold or without one', () => {
    expect(shippingAfterThreshold(65, 499, 500)).toBe(65);
    expect(shippingAfterThreshold(65, 9_999, null)).toBe(65);
  });

  it('waives the fee once the order qualifies', () => {
    expect(shippingAfterThreshold(65, 500, 500)).toBe(0);
  });
});

describe('freeShippingProgress', () => {
  it('is null without a threshold', () => {
    expect(freeShippingProgress(100, null)).toBeNull();
  });

  it('reports what is left and the ratio below the threshold', () => {
    expect(freeShippingProgress(380, 500)).toEqual({ remaining: 120, ratio: 0.76, unlocked: false });
  });

  it('is unlocked with nothing left at and above the threshold', () => {
    expect(freeShippingProgress(500, 500)).toEqual({ remaining: 0, ratio: 1, unlocked: true });
    expect(freeShippingProgress(800, 500)).toEqual({ remaining: 0, ratio: 1, unlocked: true });
  });

  it('treats a negative net amount as an empty cart', () => {
    expect(freeShippingProgress(-5, 500)).toEqual({ remaining: 500, ratio: 0, unlocked: false });
  });
});

describe('merchandiseToFreeShipping', () => {
  const T = 500;

  it('is null without a threshold, 0 once reached', () => {
    expect(merchandiseToFreeShipping({ subtotal: 100, discount: 0, threshold: null })).toBeNull();
    expect(merchandiseToFreeShipping({ subtotal: 500, discount: 0, threshold: T })).toBe(0);
  });

  it('is the net gap without a promo', () => {
    expect(merchandiseToFreeShipping({ subtotal: 188, discount: 0, threshold: T })).toBe(312);
  });

  it('a percent code discounts the top-up too: 188 zł at −10% needs ≥ 367.78 zł more, not 331', () => {
    const gap = merchandiseToFreeShipping({ subtotal: 188, discount: 18.8, threshold: T, promo: { kind: 'percent', percent: 10 } })!;
    expect(gap).toBeCloseTo(500 / 0.9 - 188, 6);
    // A 345 zł bowl falls short after the discount; a 379 zł vase qualifies.
    expect((188 + 345) * 0.9).toBeLessThan(T);
    expect((188 + 379) * 0.9).toBeGreaterThanOrEqual(T);
    expect(345).toBeLessThan(gap);
    expect(379).toBeGreaterThanOrEqual(gap);
  });

  it('a stale discount (piece just added, preview not refreshed) is covered by the rule', () => {
    // 188 + 95 just added; the preview still says 18.80 off.
    const gap = merchandiseToFreeShipping({ subtotal: 283, discount: 18.8, threshold: T, promo: { kind: 'percent', percent: 10 } })!;
    expect(gap).toBeCloseTo(500 / 0.9 - 283, 6);
  });

  it('a fixed code stays put: the gap is the net gap, or more while the code exceeds the cart', () => {
    expect(merchandiseToFreeShipping({ subtotal: 300, discount: 50, threshold: T, promo: { kind: 'fixed', amount: 50 } })).toBe(250);
    // A 200 zł code on a 95 zł cart only took 95 zł so far; the rest comes off the top-up.
    expect(merchandiseToFreeShipping({ subtotal: 95, discount: 95, threshold: T, promo: { kind: 'fixed', amount: 200 } })).toBe(605);
  });

  it('a 100% code can never reach it', () => {
    expect(merchandiseToFreeShipping({ subtotal: 95, discount: 95, threshold: T, promo: { kind: 'percent', percent: 100 } })).toBeNull();
  });
});
