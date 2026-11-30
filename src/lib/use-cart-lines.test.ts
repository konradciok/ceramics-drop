import { describe, expect, it } from 'vitest';
import { cartLinesStateOnIdsChange, type CartLinesState } from './use-cart-lines';
import type { CartLine } from './cart-lines-server';

const line = (id: string): CartLine => ({ kind: 'unavailable', id });

describe('cartLinesStateOnIdsChange', () => {
  it('keeps the previous lines still in the cart while a new id resolves', () => {
    const prev: CartLinesState = { status: 'ready', lines: [line('k01'), line('w01')] };
    expect(cartLinesStateOnIdsChange(prev, ['k01', 'w01', 't01'])).toEqual({
      status: 'refreshing',
      lines: [line('k01'), line('w01')],
    });
  });

  it('drops a removed id at once', () => {
    const prev: CartLinesState = { status: 'ready', lines: [line('k01'), line('w01')] };
    expect(cartLinesStateOnIdsChange(prev, ['w01'])).toEqual({ status: 'refreshing', lines: [line('w01')] });
  });

  it('chains through a second change while still refreshing', () => {
    const prev: CartLinesState = { status: 'refreshing', lines: [line('k01'), line('w01')] };
    expect(cartLinesStateOnIdsChange(prev, ['k01', 't01'])).toEqual({ status: 'refreshing', lines: [line('k01')] });
  });

  it('falls back to loading when nothing resolved is left, never an empty refreshing', () => {
    const prev: CartLinesState = { status: 'ready', lines: [line('k01')] };
    expect(cartLinesStateOnIdsChange(prev, ['w01'])).toEqual({ status: 'loading', lines: [] });
  });

  it('falls back to loading before the first load and after an error', () => {
    expect(cartLinesStateOnIdsChange({ status: 'loading', lines: [] }, ['k01'])).toEqual({ status: 'loading', lines: [] });
    expect(cartLinesStateOnIdsChange({ status: 'error', lines: [] }, ['k01'])).toEqual({ status: 'loading', lines: [] });
  });
});
