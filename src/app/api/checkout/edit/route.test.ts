import { describe, expect, it, vi } from 'vitest';
import type { CheckoutEditDeps } from '@/server/checkout-edit';

const m = vi.hoisted(() => ({ edit: vi.fn(), abort: vi.fn(), expire: vi.fn() }));
vi.mock('@/lib/stripe', () => ({ getStripe: () => ({}) }));
vi.mock('@/lib/supabase', () => ({ getSupabaseAdmin: () => ({}) }));
vi.mock('@/server/checkout-edit', () => ({ editCheckout: m.edit }));
vi.mock('@/server/balance-payment-events', () => ({ abortBalanceOrder: m.abort }));
vi.mock('@/lib/expire-orders', () => ({
  finalizeExpiry: m.expire, cancelPaymentIntent: vi.fn(), claimExpiryLease: vi.fn(), releaseExpiryLease: vi.fn(),
}));

import { POST } from './route';

const order = { id: 'o1', status: 'pending', payment_intent_id: 'pi_1', private_sale_id: null, promo_code: null };

describe('POST /api/checkout/edit finalize', () => {
  it('aborts a gift-card balance order (card hold released) and expires a cash one', async () => {
    let deps: CheckoutEditDeps | undefined;
    m.edit.mockImplementation(async (_body: unknown, d: CheckoutEditDeps) => { deps = d; return { status: 200, body: { ok: true } }; });
    await POST(new Request('http://localhost/api/checkout/edit', { method: 'POST', body: '{}', headers: { 'x-forwarded-for': '203.0.113.9' } }));

    await deps!.finalize({ ...order, gift_card_id: 'gc_1' }, 'lease');
    expect(m.abort).toHaveBeenCalledWith('o1', 'pi_1', expect.anything());
    expect(m.expire).not.toHaveBeenCalled();

    await deps!.finalize({ ...order, gift_card_id: null }, 'lease');
    expect(m.expire).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: 'o1' }), 'lease');
    expect(m.abort).toHaveBeenCalledTimes(1);
  });
});
