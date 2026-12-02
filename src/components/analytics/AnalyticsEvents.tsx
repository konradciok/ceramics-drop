'use client';

import { useEffect } from 'react';
import { useLocale } from 'next-intl';
import { usePathname } from 'next/navigation';
import { buildEngagementEvent, buildPageViewEvent, pushDataLayer, redactSensitiveUrl } from '@/lib/analytics';
import { claritySet } from '@/lib/clarity';
import { FALLBACK_CURRENT_DROP_ID } from '@/lib/products';
import { useCurrency } from '@/components/currency/CurrencyProvider';

export function AnalyticsEvents() {
  const pathname = usePathname();
  const locale = useLocale();
  const currency = useCurrency();

  useEffect(() => {
    pushDataLayer(
      buildPageViewEvent({
        pageLocation: window.location.href,
        pagePath: `${window.location.pathname}${window.location.search}`,
        pageTitle: document.title,
        locale,
      }),
    );
  }, [locale, pathname]);

  // Clarity session tags (coarse context, never personal data), so recordings
  // can be filtered by display currency and drop. No-op until the
  // consent-gated GTM tag has created window.clarity. The drop is the
  // committed current drop, the same id the announcement bar is pinned to.
  useEffect(() => {
    claritySet('currency', currency);
    claritySet('drop', FALLBACK_CURRENT_DROP_ID);
  }, [currency, pathname]);

  // Scroll depth is deliberately not measured here — GA4 Enhanced Measurement is
  // the single owner of scroll (and form) interactions (audit N-3). Only the
  // dwell-time signal, which EM does not provide, stays hand-rolled.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      pushDataLayer(
        buildEngagementEvent('time_on_page', {
          engagement_seconds: 30,
          page_path: redactSensitiveUrl(`${window.location.pathname}${window.location.search}`),
        }),
      );
    }, 30000);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}
