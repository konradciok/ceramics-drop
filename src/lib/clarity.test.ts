import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CLARITY_ENGAGEMENT_EVENTS,
  CLARITY_FUNNEL_EVENTS,
  clarityEvent,
  clarityEventName,
  claritySet,
  clarityUpgrade,
  mirrorToClarity,
} from './clarity';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('clarity helpers', () => {
  it('are no-ops without window (server render)', () => {
    expect(() => {
      clarityEvent('add_to_cart');
      claritySet('currency', 'PLN');
      clarityUpgrade('begin_checkout');
    }).not.toThrow();
  });

  it('are no-ops while window.clarity is absent (consent not granted)', () => {
    vi.stubGlobal('window', {});
    clarityEvent('add_to_cart');
    claritySet('currency', 'PLN');
    clarityUpgrade('begin_checkout');
    // Never creates the global itself: that would bypass the consent gate.
    expect((window as { clarity?: unknown }).clarity).toBeUndefined();
  });

  it('ignores a non-function window.clarity', () => {
    vi.stubGlobal('window', { clarity: 'not-a-function' });
    expect(() => clarityEvent('add_to_cart')).not.toThrow();
  });

  it('forwards to window.clarity once the GTM tag created it', () => {
    const clarity = vi.fn();
    vi.stubGlobal('window', { clarity });

    clarityEvent('add_to_cart');
    claritySet('currency', 'EUR');
    clarityUpgrade('begin_checkout');

    expect(clarity.mock.calls).toEqual([
      ['event', 'add_to_cart'],
      ['set', 'currency', 'EUR'],
      ['upgrade', 'begin_checkout'],
    ]);
  });

  it('swallows a throwing window.clarity', () => {
    vi.stubGlobal('window', {
      clarity: () => {
        throw new Error('boom');
      },
    });
    expect(() => clarityEvent('purchase')).not.toThrow();
  });
});

describe('clarityEventName', () => {
  it('mirrors the funnel events by name', () => {
    for (const name of CLARITY_FUNNEL_EVENTS) {
      expect(clarityEventName({ event: name })).toBe(name);
    }
  });

  it('mirrors allowlisted engagements by their type, not the wrapper', () => {
    for (const type of CLARITY_ENGAGEMENT_EVENTS) {
      expect(clarityEventName({ event: 'site_engagement', engagement_type: type })).toBe(type);
    }
  });

  it('drops everything else', () => {
    expect(clarityEventName({ event: 'page_view' })).toBeNull();
    expect(clarityEventName({ event: 'view_item_list' })).toBeNull();
    expect(clarityEventName({ event: 'site_engagement', engagement_type: 'language_change' })).toBeNull();
    expect(clarityEventName({ event: 'site_engagement' })).toBeNull();
    // An engagement type is only honoured on the site_engagement wrapper.
    expect(clarityEventName({ event: 'other', engagement_type: 'payment_failed' })).toBeNull();
  });
});

describe('mirrorToClarity', () => {
  it('upgrades the session on begin_checkout', () => {
    const clarity = vi.fn();
    vi.stubGlobal('window', { clarity });

    mirrorToClarity({ event: 'begin_checkout' });

    expect(clarity.mock.calls).toEqual([
      ['event', 'begin_checkout'],
      ['upgrade', 'begin_checkout'],
    ]);
  });

  it('does not upgrade on other events', () => {
    const clarity = vi.fn();
    vi.stubGlobal('window', { clarity });

    mirrorToClarity({ event: 'add_to_cart' });
    mirrorToClarity({ event: 'page_view' });

    expect(clarity.mock.calls).toEqual([['event', 'add_to_cart']]);
  });
});
