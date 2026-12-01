'use client';

import { useTranslations } from 'next-intl';
import { currencyFormatter } from '@/lib/format';
import { freeShippingProgress, freeShippingThreshold } from '@/lib/free-shipping';
import type { Currency } from '@/lib/currency';

/**
 * How far the cart is from free delivery (plan B6).
 *
 * `net` is what the threshold is measured on: the cart's merchandise minus the
 * promo discount, in the display currency — the same figure checkout uses
 * (src/lib/checkout-charge.ts), so "unlocked" here matches the summary.
 * `toAdd` is the merchandise still to add with the promo applied to it too
 * (merchandiseToFreeShipping); the prompt quotes it. Renders nothing without
 * a threshold. The caller decides whether the prompt applies at all (cart can
 * change, the chosen method has a non-zero rate).
 *
 * Not unlocked: one line with the amount still missing, plus a progress bar
 * (`role="progressbar"`; the line carries the number, so colour is never the
 * only signal). Unlocked: one line.
 */
export function FreeShippingProgress({
  net,
  toAdd,
  currency,
  placement,
}: {
  net: number;
  toAdd: number | null;
  currency: Currency;
  /** `form`: above the delivery options. `summary`: in the folded phone summary (hidden on desktop). */
  placement: 'form' | 'summary';
}) {
  const t = useTranslations();
  const threshold = freeShippingThreshold(currency);
  const progress = freeShippingProgress(net, threshold);
  if (!progress || threshold === null) return null;
  const { fmt } = currencyFormatter(currency);
  const testId = `free-ship-${placement}`;

  if (progress.unlocked) {
    return (
      <p className={`free-ship free-ship--${placement} free-ship--unlocked`} data-testid={testId} data-unlocked="true">
        {t('cart.freeShip.unlocked')}
      </p>
    );
  }

  // A percent promo can leave a fraction; round the ask up so adding exactly
  // that amount always gets there. Never below the net gap.
  const remaining = fmt(Math.ceil(Math.max(progress.remaining, toAdd ?? 0) - 1e-9));
  return (
    <div className={`free-ship free-ship--${placement}`} data-testid={testId} data-unlocked="false">
      <p className="free-ship-line">{t('cart.freeShip.remaining', { amount: remaining })}</p>
      <div
        className="free-ship-bar"
        role="progressbar"
        aria-label={t('cart.freeShip.label')}
        aria-valuemin={0}
        aria-valuemax={threshold}
        aria-valuenow={Math.min(threshold, Math.max(0, Math.round(net)))}
        aria-valuetext={t('cart.freeShip.remaining', { amount: remaining })}
      >
        <span className="free-ship-fill" style={{ width: `${Math.round(progress.ratio * 1000) / 10}%` }} />
      </div>
    </div>
  );
}
