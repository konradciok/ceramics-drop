import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLARITY_ENGAGEMENT_EVENTS,
  CLARITY_FUNNEL_EVENTS,
  CLARITY_QUEUE_MAX,
  CLARITY_READY_POLL_MS,
  CLARITY_READY_TIMEOUT_MS,
  clarityEvent,
  clarityEventName,
  claritySet,
  clarityUpgrade,
  dropTagValue,
  mirrorToClarity,
  resetClarityQueueForTests,
} from './clarity';

type Win = { document: { cookie: string }; clarity?: unknown };

/** A browser-ish window whose consent cookie the test controls. */
function stubWindow(consent: 'granted' | 'denied' | null, clarity?: unknown): Win {
  const win: Win = { document: { cookie: consent ? `currency_pref=pln; ciok_consent=${consent}` : 'currency_pref=pln' } };
  if (clarity !== undefined) win.clarity = clarity;
  vi.stubGlobal('window', win);
  return win;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  resetClarityQueueForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('clarity helpers', () => {
  it('are no-ops without window (server render)', () => {
    expect(() => {
      clarityEvent('add_to_cart');
      claritySet('currency', 'pln');
      clarityUpgrade('begin_checkout');
    }).not.toThrow();
  });

  it('forward to window.clarity once consent is granted and the SDK is loaded', () => {
    const clarity = vi.fn();
    stubWindow('granted', clarity);

    clarityEvent('add_to_cart');
    claritySet('currency', 'eur');
    clarityUpgrade('begin_checkout');

    expect(clarity.mock.calls).toEqual([
      ['event', 'add_to_cart'],
      ['set', 'currency', 'eur'],
      ['upgrade', 'begin_checkout'],
    ]);
  });

  it('send nothing while the consent cookie is not granted, even with the SDK loaded', () => {
    // Accepted in another tab, then withdrawn there: this tab keeps its SDK.
    for (const consent of ['denied', null] as const) {
      const clarity = vi.fn();
      stubWindow(consent, clarity);
      clarityEvent('begin_checkout');
      clarityUpgrade('begin_checkout');
      claritySet('drop', 'drop-2');
      vi.advanceTimersByTime(CLARITY_READY_TIMEOUT_MS);
      expect(clarity).not.toHaveBeenCalled();
    }
  });

  it('never replays calls made before consent was granted', () => {
    const win = stubWindow(null);
    clarityEvent('view_item');
    win.document.cookie = 'ciok_consent=granted';
    const clarity = vi.fn();
    win.clarity = clarity;
    clarityEvent('add_to_cart');
    vi.advanceTimersByTime(CLARITY_READY_POLL_MS * 4);
    expect(clarity.mock.calls).toEqual([['event', 'add_to_cart']]);
  });

  it('queue consented calls until the GTM-loaded SDK appears, then deliver them in order', () => {
    const win = stubWindow('granted');
    clarityEvent('purchase');
    claritySet('currency', 'pln');
    // Never creates the global itself: that would bypass the consent gate.
    expect(win.clarity).toBeUndefined();

    vi.advanceTimersByTime(CLARITY_READY_POLL_MS * 3);
    const clarity = vi.fn();
    win.clarity = clarity;
    vi.advanceTimersByTime(CLARITY_READY_POLL_MS);

    expect(clarity.mock.calls).toEqual([
      ['event', 'purchase'],
      ['set', 'currency', 'pln'],
    ]);
    // Later calls go straight through.
    clarityEvent('view_item');
    expect(clarity).toHaveBeenLastCalledWith('event', 'view_item');
    expect(clarity).toHaveBeenCalledTimes(3);
  });

  it('drop the queue when consent is withdrawn before the SDK appears', () => {
    const win = stubWindow('granted');
    clarityEvent('purchase');
    win.document.cookie = 'ciok_consent=denied';
    vi.advanceTimersByTime(CLARITY_READY_POLL_MS);
    const clarity = vi.fn();
    win.clarity = clarity;
    win.document.cookie = 'ciok_consent=granted';
    vi.advanceTimersByTime(CLARITY_READY_POLL_MS * 4);
    expect(clarity).not.toHaveBeenCalled();
  });

  it('give up and drop the queue when the SDK never arrives', () => {
    const win = stubWindow('granted');
    clarityEvent('purchase');
    vi.advanceTimersByTime(CLARITY_READY_TIMEOUT_MS + CLARITY_READY_POLL_MS);
    const clarity = vi.fn();
    win.clarity = clarity;
    vi.advanceTimersByTime(CLARITY_READY_POLL_MS * 4);
    expect(clarity).not.toHaveBeenCalled();
  });

  it('bound the queue', () => {
    const win = stubWindow('granted');
    for (let i = 0; i < CLARITY_QUEUE_MAX + 20; i += 1) clarityEvent(`e${i}`);
    const clarity = vi.fn();
    win.clarity = clarity;
    vi.advanceTimersByTime(CLARITY_READY_POLL_MS);
    expect(clarity).toHaveBeenCalledTimes(CLARITY_QUEUE_MAX);
    expect(clarity).toHaveBeenNthCalledWith(1, 'event', 'e0');
  });

  it('ignore a non-function window.clarity and swallow a throwing one', () => {
    stubWindow('granted', 'not-a-function');
    expect(() => clarityEvent('add_to_cart')).not.toThrow();
    resetClarityQueueForTests();
    stubWindow('granted', () => {
      throw new Error('boom');
    });
    expect(() => clarityEvent('purchase')).not.toThrow();
  });
});

describe('dropTagValue', () => {
  it('names the drops on sale now, between drops and on a failed read', () => {
    expect(dropTagValue(['drop-2'])).toBe('drop-2');
    expect(dropTagValue(['drop-3', 'drop-2'])).toBe('drop-2,drop-3');
    expect(dropTagValue([])).toBe('none');
    expect(dropTagValue(null)).toBe('unknown');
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
    stubWindow('granted', clarity);

    mirrorToClarity({ event: 'begin_checkout' });

    expect(clarity.mock.calls).toEqual([
      ['event', 'begin_checkout'],
      ['upgrade', 'begin_checkout'],
    ]);
  });

  it('does not upgrade on other events', () => {
    const clarity = vi.fn();
    stubWindow('granted', clarity);

    mirrorToClarity({ event: 'add_to_cart' });
    mirrorToClarity({ event: 'page_view' });

    expect(clarity.mock.calls).toEqual([['event', 'add_to_cart']]);
  });
});
