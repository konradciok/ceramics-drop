import { beforeEach, describe, expect, it } from 'vitest';
import { forgetHeldAttempt, readHeldAttempt, readOpenOrder, rememberHeldAttempt, rememberOpenOrder } from './open-order';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.assign(globalThis, {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
});

describe('open-order', () => {
  it('round-trips the open order and rejects a corrupt entry', () => {
    rememberOpenOrder({ orderId: 'o1', clientSecret: 'pi_1_secret_x', ids: ['k01'] });
    expect(readOpenOrder()).toEqual({ orderId: 'o1', clientSecret: 'pi_1_secret_x', ids: ['k01'] });
    store.set('acc_open_order_v1', '{not json');
    expect(readOpenOrder()).toBeNull();
  });

  it('a held attempt counts only for its own attempt and only until the hold lapses', () => {
    rememberHeldAttempt({ attemptId: 'a1', ids: ['k01'], until: 2_000 });
    expect(readHeldAttempt('a1', 1_000)?.ids).toEqual(['k01']);
    expect(readHeldAttempt('a2', 1_000)).toBeNull();
    expect(readHeldAttempt('a1', 2_000)).toBeNull();
    forgetHeldAttempt();
    expect(readHeldAttempt('a1', 1_000)).toBeNull();
  });

  it('a storage that throws never breaks the caller', () => {
    Object.assign(globalThis, { sessionStorage: { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => { throw new Error('denied'); } } });
    expect(() => rememberOpenOrder({ orderId: 'o1', clientSecret: 's', ids: [] })).not.toThrow();
    expect(readOpenOrder()).toBeNull();
    expect(() => forgetHeldAttempt()).not.toThrow();
  });
});
