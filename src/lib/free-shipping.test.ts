import { describe, expect, it } from 'vitest';
import {
  FREE_SHIPPING_THRESHOLD,
  freeShippingProgress,
  freeShippingThreshold,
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
