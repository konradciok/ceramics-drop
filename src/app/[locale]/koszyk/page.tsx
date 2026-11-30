import { setRequestLocale, getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { CartView } from '@/components/shop/CartView';
import { loadCeramicShopProducts, summariseCeramicShop } from '@/components/shop/CeramicShopScreen';
import { cartAddOnCandidates } from '@/lib/cart-addons';
import type { Product } from '@/lib/types';
import { alternatesFor } from '@/lib/seo/urls';
import type { Locale } from '@/i18n/routing';
import { getShippingRatesForDisplay } from '@/lib/shipping-rates/get';
import { checkoutDestinationOptions } from '@/lib/shipping-rates/delivery-rates';
import { checkoutCountries, defaultCheckoutCountry, DELIVERY_COUNTRY_COOKIE } from '@/lib/delivery/destinations';

// Reads the CMS-published shipping table and the live catalogue (add-on
// candidates), so it must render per request (a prerender would bake in the
// build-time code constants).
export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ sale?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'title' });
  return {
    title: t('koszyk'),
    // Cart is session-specific / often empty — keep it out of the index (also excluded from sitemap).
    robots: { index: false, follow: false },
    alternates: alternatesFor(locale as Locale, '/koszyk'),
  };
}

/**
 * Pieces the cart may offer as add-ons ("same parcel"). Best-effort: a
 * catalogue outage only hides the strip, never the cart.
 */
async function loadAddOnCandidates(): Promise<Product[]> {
  const products = await loadCeramicShopProducts().catch(() => [] as Product[]);
  return cartAddOnCandidates(summariseCeramicShop(products).available, (p) => p.price);
}

export default async function Page({ params, searchParams }: Props) {
  // A private-sale link is a locked bundle: it never shows add-ons, so it
  // skips the catalogue read.
  const { sale } = await searchParams;
  // A repeated ?sale=a&sale=b query yields string[]; collapse to a single token.
  const saleToken = Array.isArray(sale) ? (sale[0] ?? null) : (sale ?? null);
  const [{ locale }, shippingRates, requestHeaders, cookieStore, addOnCandidates] = await Promise.all([
    params,
    getShippingRatesForDisplay(),
    headers(),
    cookies(),
    saleToken === null ? loadAddOnCandidates() : Promise.resolve([] as Product[]),
  ]);
  setRequestLocale(locale);
  // The countries checkout offers (registry flags or CHECKOUT_COUNTRIES), each
  // with the table it is charged from — the same resolution /api/checkout runs.
  const countries = checkoutCountries();
  const defaultCountry = defaultCheckoutCountry(countries, {
    saved: cookieStore.get(DELIVERY_COUNTRY_COOKIE)?.value,
    ipCountry: requestHeaders.get('cf-ipcountry'),
    locale,
  });

  return (
    <main id="cart-root">
      <CartView
        privateSaleToken={saleToken}
        destinations={checkoutDestinationOptions(shippingRates, countries)}
        defaultCountry={defaultCountry}
        addOnCandidates={addOnCandidates}
      />
    </main>
  );
}
