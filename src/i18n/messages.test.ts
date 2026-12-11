import { describe, expect, it } from 'vitest';
import { COURIER_ENABLED } from '@/lib/pricing';
import { FALLBACK_CURRENT_DROP_ID } from '@/lib/products';
import { DESTINATION_COUNTRIES, DESTINATIONS, isShippable } from '@/lib/delivery/destinations';
import { FREE_SHIPPING_THRESHOLD } from '@/lib/free-shipping';
import pl from '../../messages/pl.json';
import en from '../../messages/en.json';
import es from '../../messages/es.json';
import de from '../../messages/de.json';

type MessageTree = Record<string, unknown>;

function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as MessageTree).map(([key, child]) => [key, shape(child)]),
    );
  }
  return typeof value;
}

describe('locale message files', () => {
  it('keep the same key and type shape across supported locales', () => {
    const referenceShape = shape(pl);

    expect(shape(en)).toEqual(referenceShape);
    expect(shape(es)).toEqual(referenceShape);
    expect(shape(de)).toEqual(referenceShape);
  });

  it('never name a drop other than the current one in the announcement bar', () => {
    // The bar's copy is hand-written per drop. When the next drop launches and
    // FALLBACK_CURRENT_DROP_ID is bumped (docs/new-drop-runbook.md), a bar still
    // naming the previous drop fails here instead of going stale in production.
    for (const [locale, messages] of Object.entries({ pl, en, es, de })) {
      const announce = messages.announce.toLowerCase();
      for (const [dropId, name] of Object.entries(messages.drops)) {
        if (dropId === FALLBACK_CURRENT_DROP_ID) continue;
        expect(announce, `${locale}: announce names ${dropId}`).not.toContain(name.toLowerCase());
      }
    }
  });

  it('keep current shipping timing in public copy', () => {
    for (const messages of [pl, en, es, de]) {
      const serialized = JSON.stringify(messages);

      // (A former toContain('1–3') only ever matched the "Nº 01–39" plate title.)
      expect(serialized).not.toContain('3–5');
      expect(serialized).not.toContain('75 zł');
    }
  });

  it('quote the shipping prices through placeholders, never as typed-in amounts', () => {
    // The amounts come from the CMS-published tables (src/lib/shipping-copy.ts),
    // so a /v1/shipping-rates publish cannot leave the shipping page stale.
    for (const messages of [pl, en, es, de]) {
      const { s1P, s1Li1, s1Li1d, s1Li1c, s1Li1b } = messages.shipping;
      expect(s1Li1).toContain('{lockerEs}');
      expect(s1Li1d).toContain('{lockerWest}');
      expect(s1Li1c).toContain('{lockerEu}');
      expect(s1Li1b).toContain('{courier}');
      // The courier sentence left the copy with COURIER_ENABLED = false (2026-11-24).
      expect(s1P.includes('{courier}')).toBe(COURIER_ENABLED);
      for (const text of [s1P, s1Li1, s1Li1d, s1Li1c, s1Li1b]) {
        expect(text).not.toMatch(/\d+(?:[.,]\d+)?\s?(?:zł|€|£|PLN|EUR|GBP)/);
      }
    }
  });
});

/**
 * How each locale's shipping copy names the countries checkout ships to:
 * `inText` as the prose sentences spell them (Polish locative: "w Hiszpanii"),
 * `inList` as the price list spells them (nominative). A substring match.
 */
const COPY_COUNTRY_NAMES: Record<'pl' | 'en' | 'es' | 'de', Record<string, { inText: string; inList: string }>> = {
  pl: {
    ES: { inText: 'Hiszpanii', inList: 'Hiszpania' }, PT: { inText: 'Portugalii', inList: 'Portugalia' },
    FR: { inText: 'Francji', inList: 'Francja' }, DE: { inText: 'Niemczech', inList: 'Niemcy' },
    BE: { inText: 'Belgii', inList: 'Belgia' }, NL: { inText: 'Holandii', inList: 'Holandia' },
    IT: { inText: 'Włoszech', inList: 'Włochy' }, PL: { inText: 'Polsce', inList: 'Polska' },
  },
  en: {
    ES: { inText: 'Spain', inList: 'Spain' }, PT: { inText: 'Portugal', inList: 'Portugal' },
    FR: { inText: 'France', inList: 'France' }, DE: { inText: 'Germany', inList: 'Germany' },
    BE: { inText: 'Belgium', inList: 'Belgium' }, NL: { inText: 'Netherlands', inList: 'Netherlands' },
    IT: { inText: 'Italy', inList: 'Italy' }, PL: { inText: 'Poland', inList: 'Poland' },
  },
  es: {
    ES: { inText: 'España', inList: 'España' }, PT: { inText: 'Portugal', inList: 'Portugal' },
    FR: { inText: 'Francia', inList: 'Francia' }, DE: { inText: 'Alemania', inList: 'Alemania' },
    BE: { inText: 'Bélgica', inList: 'Bélgica' }, NL: { inText: 'Países Bajos', inList: 'Países Bajos' },
    IT: { inText: 'Italia', inList: 'Italia' }, PL: { inText: 'Polonia', inList: 'Polonia' },
  },
  de: {
    ES: { inText: 'Spanien', inList: 'Spanien' }, PT: { inText: 'Portugal', inList: 'Portugal' },
    FR: { inText: 'Frankreich', inList: 'Frankreich' }, DE: { inText: 'Deutschland', inList: 'Deutschland' },
    BE: { inText: 'Belgien', inList: 'Belgien' }, NL: { inText: 'Niederlande', inList: 'Niederlande' },
    IT: { inText: 'Italien', inList: 'Italien' }, PL: { inText: 'Polen', inList: 'Polen' },
  },
};

/** "eight countries" in deliveryNotice, the home heading and the meta description. */
const COUNTRY_COUNT_WORD: Record<'pl' | 'en' | 'es' | 'de', string> = { pl: 'ośmiu', en: 'eight', es: 'ocho', de: 'acht' };

describe('shipping copy names exactly the countries checkout ships to', () => {
  const shippable = DESTINATION_COUNTRIES.filter((c) => isShippable(DESTINATIONS[c]));
  const locales = { pl, en, es, de } as const;

  it.each(Object.keys(locales) as Array<keyof typeof locales>)('%s', (locale) => {
    const messages = locales[locale];
    const names = COPY_COUNTRY_NAMES[locale];
    // A lane that opens or closes must update this map and the copy together.
    expect(Object.keys(names).sort()).toEqual([...shippable].sort());
    expect(shippable).toHaveLength(8);

    for (const country of shippable) {
      const { inText, inList } = names[country];
      expect(messages.shipping.s1P).toContain(inText);
      expect(messages.home.craft3PShipOnly).toContain(inText);
      // Each country stands in its own zone's price line, and in no other.
      const { s1Li1: es, s1Li1d: west, s1Li1c: eu } = messages.shipping;
      for (const [zone, line] of Object.entries({ es, west, eu })) {
        expect(line.includes(inList), `${country} in the '${zone}' line`).toBe(DESTINATIONS[country].zone === zone);
      }
      // The PDP zone rows name their countries too; the 'eu' row says "other countries".
      const { lockerZoneEs, lockerZoneWest } = messages.pdp;
      expect(lockerZoneEs.includes(inList)).toBe(DESTINATIONS[country].zone === 'es');
      expect(lockerZoneWest.includes(inList)).toBe(DESTINATIONS[country].zone === 'west');
    }
    const count = COUNTRY_COUNT_WORD[locale];
    expect(messages.deliveryNotice.p1).toContain(count);
    expect(messages.home.craft3HShipOnly).toContain(count);
    expect(messages.ceramicShop.metaDescription).toContain(count);
  });
});

/**
 * Copy that used to contradict the storefront (T10 of
 * docs/plans/2026-11-25-conversion-audit-action-plan.md).
 */
describe('copy agrees with what the storefront does', () => {
  const locales = { pl, en, es, de } as const;

  it.each(Object.keys(locales) as Array<keyof typeof locales>)('%s', (locale) => {
    const messages = locales[locale];

    // Terms §3 names every display currency (pl → PLN; others EUR, switchable to GBP).
    for (const code of ['PLN', 'EUR', 'GBP']) expect(messages.terms.s3P).toContain(code);

    // The Spain lane is the mainland and the Balearics; the Canaries are quoted by hand.
    expect(messages.delivery.esNote).toMatch(/Balear/);
    expect(messages.delivery.esNote).toMatch(/Kanar|Canar/);
    expect(messages.shipping.s1Li1).toMatch(/Balear/);
    expect(messages.pdp.lockerEs).toMatch(/Balear/);
    expect(messages.pdp.lockerZoneEs).toMatch(/Balear/);
    expect(messages.shipping.s1Li3).toMatch(/Kanar|Canar/);

    // Prints are not sold here and the storefront no longer points at the print
    // shop. (The `market` namespace leaves with the El Médano page, T11.)
    const storefront = Object.fromEntries(Object.entries(messages).filter(([ns]) => ns !== 'market'));
    expect(JSON.stringify(storefront)).not.toContain('anna-ciok.com');
    expect(messages.printPdp.artistBio).not.toMatch(/print|druk|odbit|lámin|Druck/i);
  });
});

/**
 * Free-shipping threshold copy (plan B6). The amounts are never typed into the
 * copy: every string takes them through a placeholder filled from
 * FREE_SHIPPING_THRESHOLD, so the copy cannot drift from what checkout does.
 */
describe('free-shipping threshold copy', () => {
  const locales = { pl, en, es, de } as const;

  it.each(Object.keys(locales) as Array<keyof typeof locales>)('%s takes every amount through a placeholder', (locale) => {
    const messages = locales[locale];
    expect(messages.cart.freeShip.remaining).toContain('{amount}');
    expect(messages.pdp.freeFrom).toContain('{amount}');
    expect(messages.shipping.s1LiFree).toContain('{freeFrom}');
    for (const placeholder of ['{freePln}', '{freeEur}', '{freeGbp}']) expect(messages.terms.s3P).toContain(placeholder);
    // No hard-coded threshold amount anywhere in the copy.
    for (const value of Object.values(FREE_SHIPPING_THRESHOLD)) {
      if (value === null) continue;
      for (const text of [messages.cart.freeShip.remaining, messages.pdp.freeFrom, messages.shipping.s1LiFree, messages.terms.s3P]) {
        expect(text).not.toMatch(new RegExp(`(^|\\D)${value}(\\D|$)`));
      }
    }
  });

  it('the terms quote a threshold for every currency, so none may be switched off while they do', () => {
    // Turning one off is a terms change first: edit terms.s3P in all four
    // locales (owner-approved copy), then the constant.
    expect(Object.values(FREE_SHIPPING_THRESHOLD).every((v) => v !== null && v > 0)).toBe(true);
  });
});
