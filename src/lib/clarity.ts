/**
 * Microsoft Clarity helpers (client-only, consent-safe by construction).
 *
 * Clarity is not loaded from code: the GTM tag "Microsoft Clarity - Official"
 * creates `window.clarity`, and that tag only fires once `analytics_storage`
 * is granted. Every helper here is a no-op until that global exists, so with
 * consent denied nothing ever reaches Clarity. Never stub `window.clarity`
 * here — creating it would bypass the consent gate.
 *
 * Never pass personal data (email, name, address, phone, order or payment
 * ids) to any of these calls: Clarity events and tags are visible to everyone
 * with access to the Clarity project. Event names and coarse page context
 * (currency, drop id) only.
 */

type ClarityFn = (...args: unknown[]) => void;

function clarityGlobal(): ClarityFn | null {
  if (typeof window === 'undefined') return null;
  const fn = (window as { clarity?: unknown }).clarity;
  return typeof fn === 'function' ? (fn as ClarityFn) : null;
}

function call(...args: unknown[]): void {
  const clarity = clarityGlobal();
  if (!clarity) return;
  try {
    clarity(...args);
  } catch {
    // Analytics must never break the storefront.
  }
}

/** Custom event: lets recordings be filtered to sessions that reached a step. */
export function clarityEvent(name: string): void {
  call('event', name);
}

/** Custom tag on the current session (coarse context only — no personal data). */
export function claritySet(key: string, value: string): void {
  call('set', key, value);
}

/** Keep this session's recording in full (Clarity otherwise samples). */
export function clarityUpgrade(reason: string): void {
  call('upgrade', reason);
}

/** dataLayer events mirrored to Clarity by name (the shopping funnel). */
export const CLARITY_FUNNEL_EVENTS = [
  'view_item',
  'add_to_cart',
  'remove_from_cart',
  'view_cart',
  'begin_checkout',
  'purchase',
] as const;

/**
 * `site_engagement` events mirrored by their `engagement_type` (the wrapper
 * name says nothing on its own): where the funnel breaks.
 */
export const CLARITY_ENGAGEMENT_EVENTS = ['checkout_validation_error', 'payment_failed'] as const;

const FUNNEL = new Set<string>(CLARITY_FUNNEL_EVENTS);
const ENGAGEMENTS = new Set<string>(CLARITY_ENGAGEMENT_EVENTS);

/** The Clarity event name for a dataLayer event, or null when it is not mirrored. */
export function clarityEventName(event: { event: string; engagement_type?: unknown }): string | null {
  if (FUNNEL.has(event.event)) return event.event;
  if (
    event.event === 'site_engagement' &&
    typeof event.engagement_type === 'string' &&
    ENGAGEMENTS.has(event.engagement_type)
  ) {
    return event.engagement_type;
  }
  return null;
}

/**
 * Mirror one dataLayer event to Clarity (allowlisted names only, never the
 * payload). A `begin_checkout` also upgrades the session so checkout
 * recordings are kept in full.
 */
export function mirrorToClarity(event: { event: string; engagement_type?: unknown }): void {
  const name = clarityEventName(event);
  if (!name) return;
  clarityEvent(name);
  if (name === 'begin_checkout') clarityUpgrade('begin_checkout');
}
