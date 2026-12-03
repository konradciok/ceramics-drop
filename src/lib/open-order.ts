/**
 * Per-tab memory of a checkout hold the cart page itself cannot keep in React
 * state. A redirect payment (P24, Bizum, a bank's 3DS page) leaves the site,
 * and any reload remounts the cart, yet the pieces stay reserved
 * (/api/inventory then reads them as taken):
 *
 * - OpenOrder: the unpaid order behind this tab's PaymentIntent. The next cart
 *   mount hands it to /api/checkout/edit, which moves its hold to the current
 *   attempt. Cleared by the return page once the payment went through.
 * - HeldAttempt: the unsent attempt that now holds `ids` (after that transfer
 *   or "Zmień"), until the hold lapses, so another remount keeps the pieces and
 *   sends the next checkout under that attempt.
 *
 * sessionStorage, like the redirect: per tab. Every access is best-effort
 * (private mode, quota): losing the record only loses the recovery.
 */
const OPEN_ORDER_KEY = 'acc_open_order_v1';
const HELD_ATTEMPT_KEY = 'acc_held_attempt_v1';
/** The same 15 minutes as a checkout's hold (RESERVE_TTL_SECS). */
export const HOLD_TTL_MS = 900_000;

/** `sentTo`: the attempt a reclaim was already sent for (its answer may have been lost). */
export type OpenOrder = { orderId: string; clientSecret: string; ids: string[]; sentTo?: string };
export type HeldAttempt = { attemptId: string; ids: string[]; until: number };

function write(key: string, value: unknown): void {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* best-effort */ }
}

function read(key: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function forget(key: string): void {
  try { sessionStorage.removeItem(key); } catch { /* best-effort */ }
}

const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.every((id) => typeof id === 'string');

export const rememberOpenOrder = (order: OpenOrder) => write(OPEN_ORDER_KEY, order);
export const forgetOpenOrder = () => forget(OPEN_ORDER_KEY);
export function readOpenOrder(): OpenOrder | null {
  const v = read(OPEN_ORDER_KEY);
  return v && typeof v.orderId === 'string' && typeof v.clientSecret === 'string' && isIds(v.ids)
    ? { orderId: v.orderId, clientSecret: v.clientSecret, ids: v.ids, ...(typeof v.sentTo === 'string' ? { sentTo: v.sentTo } : {}) }
    : null;
}

export const rememberHeldAttempt = (held: HeldAttempt) => write(HELD_ATTEMPT_KEY, held);
export const forgetHeldAttempt = () => forget(HELD_ATTEMPT_KEY);
/**
 * This tab's live hold, or null (none, or lapsed). Its attempt id wins over
 * the shared one in localStorage, which another tab may have rotated.
 */
export function readHeldAttempt(now = Date.now()): HeldAttempt | null {
  const v = read(HELD_ATTEMPT_KEY);
  return v && typeof v.attemptId === 'string' && isIds(v.ids) && typeof v.until === 'number' && v.until > now
    ? { attemptId: v.attemptId, ids: v.ids, until: v.until }
    : null;
}
