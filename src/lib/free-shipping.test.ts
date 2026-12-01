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
  // B4 ships the engine dark: switching it on is B6, with the owner's values.
  it('is unset in every currency', () => {
    expect(FREE_SHIPPING_THRESHOLD).toEqual({ pln: null, eur: null, gbp: null });
    expect(freeShippingThreshold('pln')).toBeNull();
    expect(freeShippingThreshold('eur')).toBeNull();
    expect(freeShippingThreshold('gbp')).toBeNull();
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
