// Wiring test for the admin gate in worker.ts (the Access JWT check, the CSRF
// gate and the actor-header strip). The pieces have their own unit tests in
// src/lib/admin/; this one fails if worker.ts stops calling them.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { openNextFetch } = vi.hoisted(() => ({
  openNextFetch: vi.fn<(request: Request) => Promise<Response>>(async () => new Response('app')),
}));

// Generated at build time, so it does not exist when unit tests run.
vi.mock('../.open-next/worker.js', () => ({
  default: { fetch: openNextFetch },
  DOQueueHandler: class {},
  DOShardedTagCache: class {},
  BucketCachePurge: class {},
}));
vi.mock('@/server/cms-api/entrypoint', () => ({ CmsApi: class {} }));
vi.mock('jose', () => ({
  createRemoteJWKSet: () => ({}),
  jwtVerify: async (jwt: string) => {
    if (jwt !== 'valid-jwt') throw new Error('bad signature');
    return { payload: { email: 'anna@example.com' } };
  },
}));

import worker from '../worker';

const env = {
  CF_ACCESS_TEAM_DOMAIN: 'https://team.cloudflareaccess.com',
  CF_ACCESS_AUD: 'aud',
} as CloudflareEnv;
const ctx = { waitUntil: vi.fn(), passThroughOnException: vi.fn() } as unknown as ExecutionContext;

function forwarded(): Request {
  expect(openNextFetch).toHaveBeenCalledTimes(1);
  return openNextFetch.mock.calls[0][0];
}

beforeEach(() => openNextFetch.mockClear());

describe('worker admin gate', () => {
  it('answers 404 to /admin without an Access JWT and never reaches the app', async () => {
    const res = await worker.fetch(new Request('https://anna-ciok.studio/admin'), env, ctx);
    expect(res.status).toBe(404);
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(openNextFetch).not.toHaveBeenCalled();
  });

  it('answers 403 to a cross-site admin POST even with a valid JWT', async () => {
    const request = new Request('https://anna-ciok.studio/api/admin/refund', {
      method: 'POST',
      headers: {
        'Cf-Access-Jwt-Assertion': 'valid-jwt',
        Origin: 'https://evil.example',
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    const res = await worker.fetch(request, env, ctx);
    expect(res.status).toBe(403);
    expect(openNextFetch).not.toHaveBeenCalled();
  });

  it('replaces a forged X-Admin-Actor-Email with the verified one', async () => {
    const request = new Request('https://anna-ciok.studio/admin', {
      headers: { 'Cf-Access-Jwt-Assertion': 'valid-jwt', 'X-Admin-Actor-Email': 'forged@evil.example' },
    });
    const res = await worker.fetch(request, env, ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(forwarded().headers.get('X-Admin-Actor-Email')).toBe('anna@example.com');
  });

  it('drops a forged X-Admin-Actor-Email when access carries no email (local bypass)', async () => {
    const request = new Request('http://localhost:3000/admin', {
      headers: { 'X-Admin-Actor-Email': 'forged@evil.example' },
    });
    await worker.fetch(request, { ...env, STUDIO_ADMIN_LOCAL_BYPASS: 'true' } as CloudflareEnv, ctx);
    expect(forwarded().headers.has('X-Admin-Actor-Email')).toBe(false);
  });

  it('passes storefront requests through without the admin gate', async () => {
    const res = await worker.fetch(new Request('https://anna-ciok.studio/sklep'), env, ctx);
    expect(res.status).toBe(200);
    expect(res.headers.has('X-Frame-Options')).toBe(false);
    expect(forwarded().url).toBe('https://anna-ciok.studio/sklep');
  });
});
