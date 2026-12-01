import { describe, expect, it } from 'vitest';
import { shippingCopyFreeFrom, termsFreeShippingValues } from './shipping-copy';
import { FREE_SHIPPING_THRESHOLD } from './free-shipping';
import { eur, gbp, pln } from './format';

describe('free-shipping copy values', () => {
  it('quote the threshold in the page currency: PLN on pl, EUR elsewhere', () => {
    expect(shippingCopyFreeFrom('pl')).toBe(pln(FREE_SHIPPING_THRESHOLD.pln!));
    for (const locale of ['en', 'es', 'de']) expect(shippingCopyFreeFrom(locale)).toBe(eur(FREE_SHIPPING_THRESHOLD.eur!));
  });

  it('give the terms every currency the shop charges in', () => {
    expect(termsFreeShippingValues()).toEqual({
      freePln: pln(FREE_SHIPPING_THRESHOLD.pln!),
      freeEur: eur(FREE_SHIPPING_THRESHOLD.eur!),
      freeGbp: gbp(FREE_SHIPPING_THRESHOLD.gbp!),
    });
  });
});
