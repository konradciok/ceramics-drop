import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import {
  CURRENCY_COOKIE,
  CURRENCY_COOKIE_MAX_AGE,
  currencyForCountry,
  parseCurrency,
} from './lib/currency';
import { LEGACY_REDIRECTS } from './lib/legacy-redirects';
import { printShopRedirectTarget } from './lib/print-shop-redirects';

// NOTE: This stays `middleware.ts` (not the Next 16 `proxy.ts`) on purpose.
// `@opennextjs/cloudflare` only bundles edge-runtime middleware; renaming to
// `proxy.ts` flips it to the Node.js runtime ("Proxy does not support Edge
// runtime"), which OpenNext rejects ("Node.js middleware is not currently
// supported"), breaking the Cloudflare deploy build. Revisit when OpenNext
// supports the Node-runtime proxy. The Next deprecation warning is harmless.

const handleI18n = createMiddleware(routing);

// Customer-account paths: `/konto` and `/konto/zamowienia/<id>`, with or
// without a locale prefix (the pages live under `src/app/[locale]/konto/`).
// Derived from routing.locales so a new locale can never go stale; the
// `(?:/|$)` boundary keeps `/kontakt` (and any future `/konto-*`) out.
const KONTO_RE = new RegExp(`^/(?:(?:${routing.locales.join('|')})/)?konto(?:/|$)`);
// Supabase session cookie (or one of its chunked `.0`, `.1`, … parts).
// Deliberately re-declared instead of imported from src/lib/auth/session.ts so
// anonymous storefront traffic never parses the auth stack in the edge bundle;
// a parity test in middleware.test.ts guards against the two drifting apart.
export const SB_AUTH_COOKIE_RE = /^sb-.+-auth-token(?:\.\d+)?$/;

/** Exported for unit tests — see middleware.test.ts. */
export function isKontoPath(pathname: string): boolean {
  return KONTO_RE.test(pathname);
}

const LOCALE_PREFIX_RE = new RegExp(`^/(${routing.locales.join('|')})(?=/|$)`);

// next-intl's default locale cookie (src/i18n/routing.ts does not rename it).
const LOCALE_COOKIE = 'NEXT_LOCALE';

/**
 * A fetch issued by the client-side router (prefetch or soft navigation), not a
 * document load. Next strips its own flight headers (`RSC`,
 * `Next-Router-Prefetch`) before middleware runs, but `Next-Url` — the page the
 * router was on — survives, and only the client router sends it.
 */
function isClientRouterFetch(request: NextRequest): boolean {
  return request.headers.has('next-url');
}

/**
 * Resolves a legacy Shopify URL (`/products/{handle}`, `/pages/{slug}`,
 * locale-prefixed or not) to its current path via `LEGACY_REDIRECTS`, or
 * `null` if unmapped — an unmapped legacy-shaped URL is a deliberate real
 * 404, never a bulk redirect to home (see legacy-redirects.ts). Exported for
 * unit tests — see middleware.test.ts.
 */
export function legacyRedirectTarget(pathname: string): string | null {
  const localeMatch = pathname.match(LOCALE_PREFIX_RE);
  const locale = localeMatch?.[1];
  const rest = (locale ? pathname.slice(localeMatch![0].length) : pathname).replace(/^\/+/, '');
  if (!Object.hasOwn(LEGACY_REDIRECTS, rest)) return null;
  const target = LEGACY_REDIRECTS[rest];
  return locale ? `/${locale}/${target}` : `/${target}`;
}

/**
 * Refresh an expiring customer session for `/konto` pages (RSCs cannot write
 * cookies, so the middleware owns the rotation). Reached only behind two cheap
 * guards (path regex + sb-* cookie presence) and imports the auth stack
 * lazily, so anonymous storefront traffic never parses it in the edge bundle.
 * Fail-open to signed-out rendering: an auth outage must never break a page.
 */
async function refreshKontoSession(
  request: NextRequest,
  response: ReturnType<typeof handleI18n>,
): Promise<ReturnType<typeof handleI18n>> {
  try {
    const { resolveSessionWithRefresh, applyAuthAntiCacheHeaders } = await import('./lib/auth/session');
    const { setCookies } = await resolveSessionWithRefresh(request.headers.get('cookie'));
    if (setCookies.length > 0) {
      for (const cookie of setCookies) {
        response.cookies.set(cookie.name, cookie.value, cookie.options);
      }
      // Rotated tokens ride this response — it must never be cached (§7).
      applyAuthAntiCacheHeaders(response.headers);
    }
  } catch (err) {
    console.error('konto session refresh failed', err);
  }
  return response;
}

// The frames the pickup-point maps run in (InPost Geowidget, Sendcloud picker).
// Their scripts load from other hosts. Location also needs `self`: a page can
// only delegate what it may use.
const PICKUP_MAP_FRAMES = ['https://geowidget-app.inpost.pl', 'https://servicepoints.sendcloud.sc'];

const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': `camera=(), microphone=(), geolocation=(self ${PICKUP_MAP_FRAMES.map((o) => `"${o}"`).join(' ')})`,
  'Reporting-Endpoints': 'csp="/api/csp-report"',
  // Report-only first so it can't break Stripe/GTM/GA/Meta/InPost/Clarity; tighten + enforce after observing reports.
  'Content-Security-Policy-Report-Only': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://js.stripe.com https://*.googletagmanager.com https://*.google-analytics.com https://connect.facebook.net https://geowidget.inpost.pl https://embed.sendcloud.sc https://*.clarity.ms",
    "style-src 'self' 'unsafe-inline' https://geowidget.inpost.pl",
    "img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com https://www.facebook.com https://*.clarity.ms",
    "connect-src 'self' https://api.stripe.com https://*.google-analytics.com https://*.googletagmanager.com https://api-shipx-pl.easypack24.net https://*.supabase.co https://*.clarity.ms",
    `frame-src https://js.stripe.com https://geowidget.inpost.pl https://embed.sendcloud.sc ${PICKUP_MAP_FRAMES.join(' ')}`,
    "font-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "report-uri /api/csp-report",       // legacy reporting (Safari/older Chromium)
    "report-to csp",                      // modern reporting group (Reporting-Endpoints)
  ].join('; '),
};

// `Secure` only over HTTPS — omitting it on http://localhost lets the currency
// switcher work in local dev (a Secure cookie is dropped on plain http).
const COOKIE_SECURE = process.env.NODE_ENV === 'production';

function applySecurityHeaders(response: ReturnType<typeof handleI18n>): void {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
}

function setCurrencyCookie(response: ReturnType<typeof handleI18n>, currency: string): void {
  response.cookies.set(CURRENCY_COOKIE, currency, {
    path: '/',
    maxAge: CURRENCY_COOKIE_MAX_AGE,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
  });
}

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const forcedCurrency = parseCurrency(request.nextUrl.searchParams.get('currency'));
  const hasCurrencyCookie = request.cookies.has(CURRENCY_COOKIE);

  // The `gb` locale was collapsed into `en` (currency is now a cookie, see
  // currency.ts). Permanently redirect any legacy `/gb` or `/gb/*` URL to its
  // `/en` equivalent, preserving the rest of the path and the query string. A
  // bookmarked `/gb` URL used to guarantee GBP pricing, so seed GBP for these
  // visitors (unless they already chose a currency), and carry the security
  // headers the normal response path sets.
  if (/^\/gb(?=\/|$)/.test(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = '/en' + pathname.slice('/gb'.length);
    const redirect = NextResponse.redirect(url, 301);
    if (!hasCurrencyCookie) setCurrencyCookie(redirect, 'gbp');
    // This 301 carries a per-visitor `Set-Cookie: currency_pref`; mark it
    // uncacheable so a shared/CDN cache can't replay one visitor's currency
    // seed onto another. The redirect itself is cheap to recompute.
    redirect.headers.set('Cache-Control', 'private, no-store');
    applySecurityHeaders(redirect);
    return redirect;
  }

  // Fine-art prints moved to their own shop (2026-11): every former print URL
  // (PDP, /fine-art-prints, /kolekcje/*) 301s to the matching page there. The
  // query string rides along so campaign/UTM parameters survive the hop. No
  // visitor-specific cookie is set, so this is cacheable.
  const printShopTarget = printShopRedirectTarget(pathname);
  if (printShopTarget) {
    const url = new URL(printShopTarget);
    url.search = request.nextUrl.search;
    const redirect = NextResponse.redirect(url, 301);
    applySecurityHeaders(redirect);
    return redirect;
  }

  // Legacy Shopify URLs (P0-07 / SEO-017): a handful of confirmed, verified
  // mappings 301 to their current equivalent; everything else legacy-shaped
  // falls through to a real 404 (see legacy-redirects.ts — never bulk-redirect
  // to home). No visitor-specific cookie is set here, so this is cacheable.
  const legacyTarget = legacyRedirectTarget(pathname);
  if (legacyTarget) {
    const url = request.nextUrl.clone();
    url.pathname = legacyTarget;
    const redirect = NextResponse.redirect(url, 301);
    applySecurityHeaders(redirect);
    return redirect;
  }

  // First-time visitors have no currency preference yet: derive it from
  // Cloudflare's edge geolocation (GB → GBP, everyone else → EUR). Setting it on
  // the *request* too makes the current render's `getCurrency()` see it (correct
  // first paint), and on the *response* persists it for subsequent navigations.
  const currency = forcedCurrency ?? currencyForCountry(request.headers.get('CF-IPCountry'));
  if (forcedCurrency || !hasCurrencyCookie) {
    request.cookies.set(CURRENCY_COOKIE, currency);
  }

  // Client-router fetches must not change the visitor's language. next-intl
  // re-syncs NEXT_LOCALE to the URL's locale on every prefixed request, so the
  // `/en/*` prefetches an /en page keeps issuing while an en-US visitor picks PL
  // landed after the switch and wrote `en` back — every unprefixed link then
  // bounced to /en/* and EUR. On the client side the cookie is next-intl's job
  // (its router and Link write it on a locale switch), so presenting the
  // prefix's locale as the current cookie makes the server sync a no-op there.
  // Document loads (typed URL, reload, external link) still switch as before.
  const routerFetchLocale = isClientRouterFetch(request)
    ? pathname.match(LOCALE_PREFIX_RE)?.[1]
    : undefined;
  if (routerFetchLocale) request.cookies.set(LOCALE_COOKIE, routerFetchLocale);

  const response = handleI18n(request);

  if (forcedCurrency || !hasCurrencyCookie) {
    setCurrencyCookie(response, currency);
  }

  // Rendered prices depend on the currency cookie, so a shared cache must key on
  // it — otherwise one visitor's currency could be served to another.
  response.headers.append('Vary', 'Cookie');

  applySecurityHeaders(response);

  // Customer session refresh — account paths only, and only when a Supabase
  // auth cookie exists (anonymous visitors skip in these two cheap guards).
  if (
    isKontoPath(pathname) &&
    request.cookies.getAll().some((cookie) => SB_AUTH_COOKIE_RE.test(cookie.name))
  ) {
    return refreshKontoSession(request, response);
  }

  return response;
}

export const config = {
  // `admin` is excluded so the internal dashboard (outside [locale]) isn't
  // rewritten /admin → /pl/admin (which would 404).
  matcher: ['/((?!api|admin|_next|_vercel|.*\\..*).*)'],
};
