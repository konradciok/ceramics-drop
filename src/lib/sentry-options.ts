import type { BrowserOptions, EdgeOptions, NodeOptions } from '@sentry/nextjs';

const dsn = process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN;

const isDev = process.env.NODE_ENV === 'development';

/**
 * Local `next dev` / E2E shells share the production project's DSN via
 * .env.local and were landing there as environment=development noise, so
 * development sends nothing unless explicitly opted in. `NEXT_PUBLIC_` because
 * the browser bundle only sees inlined public vars — a plain server var would
 * silently leave the client side disabled even when opted in.
 */
const sendAllowed = !isDev || process.env.NEXT_PUBLIC_SENTRY_SEND_IN_DEV === '1';

/** The event type Sentry hands `beforeSend` — derived so we never guess the export name. */
type SentryEvent = Parameters<NonNullable<NodeOptions['beforeSend']>>[0];

// worker.ts forwards every header to Next, so on /admin the Cloudflare Access
// JWT reaches captured request data; a leaked one replays as an admin login.
const SCRUB_HEADERS = new Set([
  'cookie', 'authorization', 'x-forwarded-for',
  'cf-access-jwt-assertion', 'cf-access-token', 'cf-access-authenticated-user-email', 'x-admin-actor-email',
]);
const MAX_EXTRA_STRING = 2_000;

/**
 * Strip request cookies + sensitive headers and truncate oversized `extra`
 * strings before an event leaves the process. The worker forwards
 * `extra: alert.sentry.extra` unscrubbed (worker.ts:112,291); this is the single
 * choke point that bounds it. Pure + exported for unit testing.
 */
export function scrubSentryEvent(event: SentryEvent): SentryEvent {
  if (event.request) {
    delete event.request.cookies;
    // Strip the query string from the request URL (and the separate query_string
    // field): it can carry capability tokens — ?sale= / ?preview= /
    // payment_intent_client_secret / ?order= — the same vectors Plan 1 redacts for
    // analytics, and Sentry captures the URL even with sendDefaultPii:false. Dropped
    // wholesale so a future sensitive param needs no allowlist maintained here.
    if (typeof event.request.url === 'string') {
      event.request.url = event.request.url.split(/[?#]/)[0];
    }
    delete event.request.query_string;
    if (event.request.headers) {
      // Header names are case-insensitive — a runtime may deliver `Cookie` /
      // `Authorization` / `X-Forwarded-For` in any casing. Compare on a
      // lowercased key so none slip through, then delete by the original key.
      for (const key of Object.keys(event.request.headers)) {
        if (SCRUB_HEADERS.has(key.toLowerCase())) delete event.request.headers[key];
      }
    }
  }
  if (event.extra) {
    for (const [k, v] of Object.entries(event.extra)) {
      if (typeof v === 'string' && v.length > MAX_EXTRA_STRING) {
        event.extra[k] = `${v.slice(0, MAX_EXTRA_STRING)}…`;
      }
    }
  }
  return event;
}

export type UserAgentClass = 'none' | 'bot' | 'browser' | 'other';

// Heuristic, for triage only — crawlers, HTTP libraries and monitors.
const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|externalagent|headless|python|aiohttp|go-http-client|curl|wget|faraday|okhttp|java\/|axios|node-fetch|undici|scrapy|uptime|lighthouse/i;

/** Coarse client class for a User-Agent string: bot, browser, other, or none when absent. */
export function classifyUserAgent(ua: string | undefined): UserAgentClass {
  if (!ua) return 'none';
  if (BOT_UA.test(ua)) return 'bot';
  if (/^Mozilla\/5\.0/i.test(ua)) return 'browser';
  return 'other';
}

/**
 * Server/edge only: move the client's User-Agent (and UA client hints) off
 * `event.request.headers`. Sentry's inbound filters (web-crawlers,
 * legacy-browsers) match on that header, so a server-side error triggered by
 * a crawler request — e.g. a catalogue fallback that 404'd a live product for
 * PetalBot — was silently dropped at ingest. Browser events keep the header:
 * there the filters do useful work. The UA is preserved for triage as the
 * `ua_class` tag plus a `client_user_agent` context, neither of which the
 * filters read. Pure + exported for unit testing.
 */
export function stripServerUserAgent(event: SentryEvent): SentryEvent {
  const headers = event.request?.headers;
  if (!headers) return event;
  let ua: string | undefined;
  for (const key of Object.keys(headers)) {
    const lower = key.toLowerCase();
    if (lower === 'user-agent') {
      ua = headers[key];
      delete headers[key];
    } else if (lower.startsWith('sec-ch-ua')) {
      delete headers[key];
    }
  }
  const uaClass = classifyUserAgent(ua);
  event.tags = { ...event.tags, ua_class: uaClass };
  if (ua) {
    event.contexts = {
      ...event.contexts,
      client_user_agent: { value: ua.slice(0, MAX_EXTRA_STRING), class: uaClass },
    };
  }
  return event;
}

/**
 * True when every stack frame of every exception comes from `<anonymous>` —
 * code run through eval / new Function. Our webpack bundles and GTM tags all
 * load from real URLs, so such a stack belongs to a script a browser extension
 * or automation tool injected (CERAMICS-DROP-3A: an `addEventListener` hook
 * recursing into itself). Events with no frames are kept.
 */
export function isInjectedScriptError(event: SentryEvent): boolean {
  const frames = (event.exception?.values ?? []).flatMap((v) => v.stacktrace?.frames ?? []);
  return frames.length > 0 && frames.every((f) => f.filename === '<anonymous>');
}

/** Shared Sentry init options for all Next.js runtimes. */
export function getBaseSentryOptions(): Partial<NodeOptions & EdgeOptions & BrowserOptions> {
  if (!dsn) {
    return {};
  }

  return {
    dsn,
    // Belt-and-braces with isSentryEnabled(): the entrypoints already skip
    // init when this is false; keep the SDK inert for any direct caller too.
    enabled: sendAllowed,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    // Correlate every event with the release that shipped it. Inlined at build
    // from package.json (next.config.ts) — matches the source-map `release`.
    release: process.env.NEXT_PUBLIC_APP_VERSION,
    tracesSampleRate: isDev ? 1.0 : 0.1,
    sendDefaultPii: false,
    beforeSend: (event) => (isInjectedScriptError(event) ? null : scrubSentryEvent(event)),
    ignoreErrors: [
      // Android WebView GC artifact from GTM/GA4 keyboard telemetry — not our code.
      /Java object is gone/,
      // Instagram in-app browser bridge scripts (navigation_performance_logger,
      // sendDataToNative) failing on their own native handlers — not our code.
      /454: Handling is disabled/,
      /Error invoking postMessage/,
      /window\.webkit\.messageHandlers/,
      // Brave/Firefox on iOS run their own user scripts in the page (`__firefox__`
      // is their reader-mode/helper namespace; `window.ethereum` is Brave Wallet's
      // injected provider). They fail as inline "global code" on our URL, so they
      // look in-app — but nothing in this codebase touches either global.
      /__firefox__/,
      /window\.ethereum\b/,
    ],
  };
}

/** Init options for the server (nodejs) and edge runtimes: the base options plus stripServerUserAgent. */
export function getServerSentryOptions(): Partial<NodeOptions & EdgeOptions> {
  const base = getBaseSentryOptions();
  if (!base.dsn) return base;
  return {
    ...base,
    beforeSend: (event) => stripServerUserAgent(scrubSentryEvent(event)),
  };
}

/** True when a DSN is configured AND this runtime is allowed to send (see sendAllowed). */
export function isSentryEnabled(): boolean {
  return Boolean(dsn) && sendAllowed;
}
