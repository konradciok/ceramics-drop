import { currencyFormatter } from './format';
import type { Currency } from './currency';
import type { ShippingRatesBundle } from './shipping-rates/last-known-good';
import { freeShippingThreshold } from './free-shipping';

/**
 * The /dostawa-i-zwroty copy quotes PLN on the Polish page and EUR on the
 * en/es/de pages — each locale's default display currency. The page is the
 * same for every visitor, so it does not follow the `currency_pref` cookie.
 */
export function shippingCopyCurrency(locale: string): Currency {
  return locale === 'pl' ? 'pln' : 'eur';
}

/**
 * ICU values for `shipping.s1Li1` ({lockerEs}), `shipping.s1Li1d` ({lockerWest}),
 * `shipping.s1Li1c` ({lockerEu}) and the courier line `shipping.s1Li1b`
 * ({courier}, shown only with COURIER_ENABLED), formatted from the
 * CMS-published tables checkout charges from (getShippingRatesForDisplay) — so
 * the copy can never drift from them.
 * The locker prices are the three `lockers` zones (ShippingZone).
 */
export function shippingCopyValues(
  locale: string,
  rates: Pick<ShippingRatesBundle, 'domestic' | 'lockers'>,
): { lockerEs: string; lockerWest: string; lockerEu: string; courier: string } {
  const currency = shippingCopyCurrency(locale);
  const { fmt } = currencyFormatter(currency);
  return {
    lockerEs: fmt(rates.lockers.es[currency]),
    lockerWest: fmt(rates.lockers.west[currency]),
    lockerEu: fmt(rates.lockers.eu[currency]),
    courier: fmt(rates.domestic[currency].kurier),
  };
}

/**
 * ICU value for `shipping.s1LiFree` ({freeFrom}): the free-shipping threshold
 * in the page's currency, or `null` when there is none (the line is then not
 * rendered).
 */
export function shippingCopyFreeFrom(locale: string): string | null {
  const currency = shippingCopyCurrency(locale);
  const threshold = freeShippingThreshold(currency);
  return threshold === null ? null : currencyFormatter(currency).fmt(threshold);
}

/**
 * ICU values for `terms.s3P` ({freePln}, {freeEur}, {freeGbp}): the terms
 * state the threshold of every currency the shop charges in, whatever the page
 * language. Every threshold must be set while the terms quote them —
 * src/i18n/messages.test.ts fails otherwise, so switching one off starts with
 * a terms edit.
 */
export function termsFreeShippingValues(): { freePln: string; freeEur: string; freeGbp: string } {
  const value = (currency: Currency) => {
    const threshold = freeShippingThreshold(currency);
    return threshold === null ? '' : currencyFormatter(currency).fmt(threshold);
  };
  return { freePln: value('pln'), freeEur: value('eur'), freeGbp: value('gbp') };
}
