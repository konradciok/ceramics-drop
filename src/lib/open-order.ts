/**
 * The unpaid order behind this tab's open PaymentIntent. A redirect payment
 * (P24, Bizum, a bank's 3DS page) leaves the site, so the cart's in-memory
 * payment step is gone when the buyer comes back unpaid, while the order still
 * holds the pieces. The next cart mount hands it to /api/checkout/edit, which
 * moves the hold to the current attempt; without that the cart read the
 * buyer's own pieces as taken and dropped them. sessionStorage: per tab, like
 * the redirect itself. Cleared by the return page once the payment went through.
 */
const KEY = 'acc_open_order_v1';

export type OpenOrder = { orderId: string; clientSecret: string };

export function rememberOpenOrder(order: OpenOrder): void {
  sessionStorage.setItem(KEY, JSON.stringify(order));
}

export function readOpenOrder(): OpenOrder | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<OpenOrder> | null;
    return typeof value?.orderId === 'string' && typeof value.clientSecret === 'string'
      ? { orderId: value.orderId, clientSecret: value.clientSecret }
      : null;
  } catch {
    return null;
  }
}

export function forgetOpenOrder(): void {
  sessionStorage.removeItem(KEY);
}
