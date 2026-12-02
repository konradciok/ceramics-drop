/**
 * Microsoft Clarity helpers (client-only, consent-safe by construction).
 *
 * Clarity is not loaded from code: the GTM tag "Microsoft Clarity - Official"
 * creates `window.clarity`, and that tag only fires once `analytics_storage`
 * is granted. Never stub `window.clarity` here — creating it would bypass the
 * consent gate.
 *
 * Every call is checked twice:
 * - against the consent cookie at the moment of the call. A buyer can accept
 *   in one tab and withdraw in another: only the withdrawing tab reloads, and
 *   the first one keeps a live `window.clarity`. Its calls must stop anyway.
 *   Without `granted`, a call is dropped and never replayed later.
 * - against SDK availability. GTM loads after hydration, so a consented
 *   `view_item` on the landing page or a `purchase` on the Stripe return page
 *   can come before the SDK. Those calls wait in a short queue, delivered once
 *   `window.clarity` exists. The queue is dropped if consent is withdrawn or the
 *   SDK never arrives (blocked by the browser, for example).
 *
 * The withdrawal signal itself (`consentv2` denied in `setConsent`) talks to
 * `window.clarity` directly and does not go through this gate.
 *
 * Never pass personal data (email, name, address, phone, order or payment
 * ids) to any of these calls: Clarity events and tags are visible to everyone
 * with access to the Clarity project. Event names and coarse page context
 * (currency, drop id) only.
 */

import { readConsent } from '../components/consent/consent-mode';

type ClarityFn = (...args: unknown[]) => void;

/** Upper bound on calls held while the SDK loads (a page view sends a handful). */
export const CLARITY_QUEUE_MAX = 50;
export const CLARITY_READY_POLL_MS = 250;
/** Give up waiting for the SDK after this long and drop the queue. */
export const CLARITY_READY_TIMEOUT_MS = 30_000;

let pending: unknown[][] = [];
let pollTimer: ReturnType<typeof setInterval> | null = null;

function clarityGlobal(): ClarityFn | null {
  const fn = (window as { clarity?: unknown }).clarity;
  return typeof fn === 'function' ? (fn as ClarityFn) : null;
}

function consentGranted(): boolean {
  try {
    return readConsent(window.document?.cookie ?? '') === 'granted';
  } catch {
    return false;
  }
}

function send(clarity: ClarityFn, args: unknown[]): void {
  try {
    clarity(...args);
  } catch {
    // Analytics must never break the storefront.
  }
}

function stopWaiting(): void {
  if (pollTimer !== null) clearInterval(pollTimer);
  pollTimer = null;
}

/** Deliver or discard the queue. Returns false while it must keep waiting. */
function flush(): boolean {
  if (!consentGranted()) {
    pending = [];
    return true;
  }
  const clarity = clarityGlobal();
  if (!clarity) return false;
  const batch = pending;
  pending = [];
  for (const args of batch) send(clarity, args);
  return true;
}

function waitForClarity(): void {
  if (pollTimer !== null) return;
  const started = Date.now();
  pollTimer = setInterval(() => {
    if (flush()) {
      stopWaiting();
    } else if (Date.now() - started >= CLARITY_READY_TIMEOUT_MS) {
      pending = [];
      stopWaiting();
    }
  }, CLARITY_READY_POLL_MS);
}

function call(...args: unknown[]): void {
  if (typeof window === 'undefined') return;
  if (!consentGranted()) {
    pending = [];
    return;
  }
  if (pending.length < CLARITY_QUEUE_MAX) pending.push(args);
  if (!flush()) waitForClarity();
  else stopWaiting();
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

/** Test-only: forget queued calls and stop waiting for the SDK. */
export function resetClarityQueueForTests(): void {
  pending = [];
  stopWaiting();
}

/**
 * The `drop` session tag for the drops on sale now: their ids, sorted and
 * comma-separated; `none` between drops; `unknown` when the state could not be
 * read.
 */
export function dropTagValue(activeDropIds: readonly string[] | null): string {
  if (activeDropIds === null) return 'unknown';
  if (activeDropIds.length === 0) return 'none';
  return [...activeDropIds].sort().join(',');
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
