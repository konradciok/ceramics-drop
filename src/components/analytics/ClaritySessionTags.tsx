'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { claritySet } from '@/lib/clarity';
import { CONSENT_CHANGE_EVENT, type ConsentValue } from '@/components/consent/consent-mode';
import { useCurrency } from '@/components/currency/CurrencyProvider';

/**
 * Clarity session tags (coarse context, never personal data), so recordings
 * can be filtered by display currency and drop. Sent on every page view and
 * again when the visitor grants consent mid-page: the tags sent before that
 * were dropped by the consent gate in `src/lib/clarity.ts`, and the SDK the
 * consent update loads would otherwise record the page untagged. Until the
 * SDK exists, the calls wait in clarity.ts's queue.
 */
export function ClaritySessionTags({ drop }: { drop: string }) {
  const pathname = usePathname();
  const currency = useCurrency();

  useEffect(() => {
    const send = () => {
      claritySet('currency', currency);
      claritySet('drop', drop);
    };
    send();
    const onConsent = (event: Event) => {
      const value = (event as CustomEvent<{ value: ConsentValue }>).detail?.value;
      if (value === 'granted') send();
    };
    window.addEventListener(CONSENT_CHANGE_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, onConsent);
  }, [currency, drop, pathname]);

  return null;
}
