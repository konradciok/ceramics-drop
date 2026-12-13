import { describe, expect, it, vi } from 'vitest';
import { INSTAGRAM_FEED_KEY, parseInstagramFeed } from '@/lib/instagram-feed';
import { INSTAGRAM_SYNC_INTERVAL_MS, syncInstagramFeed } from './instagram-sync';

const FEED_URL = 'https://feeds.behold.so/test';
const NOW = Date.parse('2026-12-13T12:00:00.000Z');

function memoryBucket(initial: Record<string, string> = {}) {
  const store = new Map<string, { value: unknown; contentType?: string }>(
    Object.entries(initial).map(([k, v]) => [k, { value: v }]),
  );
  const bucket = {
    store,
    head: vi.fn(async (key: string) => (store.has(key) ? ({ key } as R2Object) : null)),
    get: vi.fn(async (key: string) => {
      const hit = store.get(key);
      return hit ? ({ key, body: new Response(hit.value as string).body } as R2ObjectBody) : null;
    }),
    put: vi.fn(async (key: string, value: unknown, opts?: R2PutOptions) => {
      store.set(key, { value, contentType: opts?.httpMetadata?.contentType });
      return { key } as R2Object;
    }),
  };
  return bucket;
}

function post(n: number) {
  return {
    mediaType: 'IMAGE',
    permalink: `https://www.instagram.com/p/${n}/`,
    caption: `post ${n}`,
    sizes: { medium: { mediaUrl: `https://behold.pictures/${n}`, width: 525, height: 700 } },
  };
}

function fakeFetch(feed: unknown, images: Record<string, { type: string; status?: number }> = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === FEED_URL) return Response.json(feed);
    const img = images[url] ?? { type: 'image/jpeg' };
    return new Response(`bytes:${url}`, { status: img.status ?? 200, headers: { 'content-type': img.type } });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

function snapshotOf(bucket: ReturnType<typeof memoryBucket>) {
  return parseInstagramFeed(JSON.parse(bucket.store.get(INSTAGRAM_FEED_KEY)!.value as string));
}

describe('syncInstagramFeed', () => {
  it('is a no-op without a feed URL', async () => {
    const bucket = memoryBucket();
    const fetchImpl = fakeFetch({ posts: [] });
    expect(await syncInstagramFeed({ PRINT_ASSETS: bucket as unknown as R2Bucket }, NOW, fetchImpl)).toBe('disabled');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('copies images into site-media and writes the snapshot', async () => {
    const bucket = memoryBucket();
    const fetchImpl = fakeFetch({ posts: [post(1), post(2)] }, { 'https://behold.pictures/2': { type: 'image/webp' } });
    const env = { PRINT_ASSETS: bucket as unknown as R2Bucket, BEHOLD_FEED_URL: FEED_URL };

    expect(await syncInstagramFeed(env, NOW, fetchImpl)).toBe('synced');

    const snapshot = snapshotOf(bucket)!;
    expect(snapshot.fetchedAt).toBe(new Date(NOW).toISOString());
    expect(snapshot.posts.map((p) => p.permalink)).toEqual(['https://www.instagram.com/p/1/', 'https://www.instagram.com/p/2/']);
    expect(snapshot.posts[0].imageKey).toMatch(/^[a-f0-9]{64}\.jpg$/);
    expect(snapshot.posts[1].imageKey).toMatch(/^[a-f0-9]{64}\.webp$/);
    for (const p of snapshot.posts) {
      expect(bucket.store.has(`site-media/${p.imageKey}`)).toBe(true);
    }
  });

  it('skips the work while the snapshot is fresh, and refreshes it once stale', async () => {
    const bucket = memoryBucket();
    const env = { PRINT_ASSETS: bucket as unknown as R2Bucket, BEHOLD_FEED_URL: FEED_URL };
    await syncInstagramFeed(env, NOW, fakeFetch({ posts: [post(1)] }));

    const again = fakeFetch({ posts: [post(1)] });
    expect(await syncInstagramFeed(env, NOW + INSTAGRAM_SYNC_INTERVAL_MS - 1, again)).toBe('fresh');
    expect(again).not.toHaveBeenCalled();

    expect(await syncInstagramFeed(env, NOW + INSTAGRAM_SYNC_INTERVAL_MS, again)).toBe('synced');
    // Same bytes → same key: the image is not uploaded a second time.
    const imagePuts = bucket.put.mock.calls.filter(([key]) => key !== INSTAGRAM_FEED_KEY);
    expect(imagePuts).toHaveLength(1);
  });

  it('skips a post whose image fails or is not an image', async () => {
    const bucket = memoryBucket();
    const fetchImpl = fakeFetch(
      { posts: [post(1), post(2), post(3)] },
      { 'https://behold.pictures/1': { type: 'image/jpeg', status: 404 }, 'https://behold.pictures/2': { type: 'text/html' } },
    );
    await syncInstagramFeed({ PRINT_ASSETS: bucket as unknown as R2Bucket, BEHOLD_FEED_URL: FEED_URL }, NOW, fetchImpl);
    expect(snapshotOf(bucket)!.posts.map((p) => p.permalink)).toEqual(['https://www.instagram.com/p/3/']);
  });

  it('keeps the last snapshot when the feed fails or comes back empty', async () => {
    const old = JSON.stringify({ fetchedAt: '2026-12-01T00:00:00.000Z', posts: [] });
    const bucket = memoryBucket({ [INSTAGRAM_FEED_KEY]: old });
    const env = { PRINT_ASSETS: bucket as unknown as R2Bucket, BEHOLD_FEED_URL: FEED_URL };

    const down = vi.fn(async () => new Response('nope', { status: 503 })) as unknown as typeof fetch;
    await expect(syncInstagramFeed(env, NOW, down)).rejects.toThrow('instagram_feed_http_503');
    await expect(syncInstagramFeed(env, NOW, fakeFetch({ posts: [] }))).rejects.toThrow('instagram_feed_empty');
    expect(bucket.store.get(INSTAGRAM_FEED_KEY)!.value).toBe(old);
  });
});
