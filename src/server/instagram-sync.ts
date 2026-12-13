/**
 * Cron sync for the homepage Instagram grid (src/lib/instagram-feed.ts).
 *
 * Runs on every 15-min tick but only does work once the snapshot is a day old,
 * so the Behold free plan (1,200 feed requests a month) sees ~30. Images are
 * copied into R2 site-media because Instagram/Behold URLs are not ours to keep.
 * A failure keeps the previous snapshot and throws for the caller to alert.
 */
import {
  INSTAGRAM_FEED_KEY,
  parseBeholdFeed,
  readInstagramFeed,
  type InstagramPost,
} from '@/lib/instagram-feed';
import { SITE_MEDIA_PREFIX } from '@/lib/site-media';

export const INSTAGRAM_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 10_000;
const IMAGE_EXT: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

type SyncEnv = { PRINT_ASSETS: R2Bucket; BEHOLD_FEED_URL?: string };
export type InstagramSyncResult = 'disabled' | 'fresh' | 'synced';

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Downloads one image into site-media; returns its key, or null to skip the post. */
async function storeImage(bucket: R2Bucket, url: string, fetchImpl: typeof fetch): Promise<string | null> {
  const res = await fetchImpl(url, {
    headers: { accept: 'image/webp,image/*' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const contentType = res.headers.get('content-type')?.split(';')[0].trim() ?? '';
  const ext = IMAGE_EXT[contentType];
  if (!res.ok || !ext) return null;
  const bytes = await res.arrayBuffer();
  const sha256 = toHex(await crypto.subtle.digest('SHA-256', bytes));
  const key = `${sha256}.${ext}`;
  // Content-addressed: an image already stored by a previous sync is reused.
  if (!(await bucket.head(SITE_MEDIA_PREFIX + key))) {
    await bucket.put(SITE_MEDIA_PREFIX + key, bytes, { httpMetadata: { contentType }, sha256 });
  }
  return key;
}

export async function syncInstagramFeed(
  env: SyncEnv,
  now: number = Date.now(),
  fetchImpl: typeof fetch = fetch,
): Promise<InstagramSyncResult> {
  if (!env.BEHOLD_FEED_URL) return 'disabled';
  const bucket = env.PRINT_ASSETS;

  const current = await readInstagramFeed(bucket);
  if (current && now - Date.parse(current.fetchedAt) < INSTAGRAM_SYNC_INTERVAL_MS) return 'fresh';

  const res = await fetchImpl(env.BEHOLD_FEED_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`instagram_feed_http_${res.status}`);
  const posts = parseBeholdFeed(await res.json());

  // shortcut: images of posts that drop out of the feed stay in R2 (≤6 small files a day); add a cleanup if the bucket ever matters.
  const stored: InstagramPost[] = [];
  for (const { imageUrl, ...post } of posts) {
    const imageKey = await storeImage(bucket, imageUrl, fetchImpl);
    if (imageKey) stored.push({ ...post, imageKey });
  }
  // An empty result would blank the grid; keep the last good snapshot instead.
  if (stored.length === 0) throw new Error('instagram_feed_empty');

  await bucket.put(INSTAGRAM_FEED_KEY, JSON.stringify({ fetchedAt: new Date(now).toISOString(), posts: stored }), {
    httpMetadata: { contentType: 'application/json' },
  });
  return 'synced';
}
