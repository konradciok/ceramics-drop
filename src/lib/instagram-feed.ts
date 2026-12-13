/**
 * Homepage Instagram grid (docs/plans/2026-12-13-homepage-instagram-feed-plan.md).
 *
 * The cron (`src/server/instagram-sync.ts`) reads the Behold JSON feed, copies
 * each post image into R2 site-media, and writes a small snapshot. The homepage
 * renders only that snapshot, so no visitor request ever reaches Behold or Meta.
 */
import { IMAGE_KEY_RE, SITE_MEDIA_PREFIX } from '@/lib/site-media';

/** R2 key of the snapshot. Not servable by /api/media (fails SITE_MEDIA_KEY_RE). */
export const INSTAGRAM_FEED_KEY = `${SITE_MEDIA_PREFIX}instagram-feed.json`;
export const INSTAGRAM_MAX_POSTS = 6;
const ALT_MAX_CHARS = 120;

export type InstagramPost = {
  permalink: string;
  /** Bare site-media key (`<sha256>.<ext>`), served by /api/media/<key>. */
  imageKey: string;
  width: number;
  height: number;
  /** Empty when the post has neither alt text nor caption; the page falls back to generic copy. */
  alt: string;
  isVideo: boolean;
};

export type InstagramFeed = { fetchedAt: string; posts: InstagramPost[] };

/** A Behold post reduced to what we keep, before its image is copied to R2. */
export type BeholdPost = Omit<InstagramPost, 'imageKey'> & { imageUrl: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function isPositiveInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0;
}

function hostOf(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.hostname : null;
  } catch {
    return null;
  }
}

/** Posts link out only to Instagram itself. */
function isInstagramPermalink(url: unknown): url is string {
  return typeof url === 'string' && hostOf(url) === 'www.instagram.com';
}

/** The cron downloads these server-side, so only Behold's image CDN is allowed. */
function isBeholdImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const host = hostOf(url);
  return host === 'behold.pictures' || (host?.endsWith('.behold.pictures') ?? false);
}

function altOf(post: Record<string, unknown>): string {
  const raw = [post.altText, post.prunedCaption, post.caption].find(
    (v): v is string => typeof v === 'string' && v.trim() !== '',
  );
  if (!raw) return '';
  const text = raw.replace(/\s+/g, ' ').trim();
  return text.length > ALT_MAX_CHARS ? `${text.slice(0, ALT_MAX_CHARS - 1).trimEnd()}…` : text;
}

/**
 * Validates the untrusted Behold feed JSON. Drops any post without an
 * Instagram permalink or a usable `sizes.medium` image (≤700 px), keeps the
 * feed's order (newest first), and caps at INSTAGRAM_MAX_POSTS.
 */
export function parseBeholdFeed(json: unknown): BeholdPost[] {
  if (!isRecord(json) || !Array.isArray(json.posts)) return [];
  const posts: BeholdPost[] = [];
  for (const post of json.posts) {
    if (posts.length >= INSTAGRAM_MAX_POSTS) break;
    if (!isRecord(post) || !isInstagramPermalink(post.permalink)) continue;
    const medium = isRecord(post.sizes) ? post.sizes.medium : undefined;
    if (!isRecord(medium) || !isBeholdImageUrl(medium.mediaUrl)) continue;
    if (!isPositiveInt(medium.width) || !isPositiveInt(medium.height)) continue;
    posts.push({
      permalink: post.permalink,
      imageUrl: medium.mediaUrl,
      width: medium.width,
      height: medium.height,
      alt: altOf(post),
      isVideo: post.mediaType === 'VIDEO',
    });
  }
  return posts;
}

/** Validates a stored snapshot; anything malformed reads as "no snapshot". */
export function parseInstagramFeed(json: unknown): InstagramFeed | null {
  if (!isRecord(json) || typeof json.fetchedAt !== 'string' || !Array.isArray(json.posts)) return null;
  const posts = json.posts.filter(
    (p): p is InstagramPost =>
      isRecord(p) &&
      isInstagramPermalink(p.permalink) &&
      typeof p.imageKey === 'string' &&
      IMAGE_KEY_RE.test(p.imageKey) &&
      isPositiveInt(p.width) &&
      isPositiveInt(p.height) &&
      typeof p.alt === 'string' &&
      typeof p.isVideo === 'boolean',
  );
  return { fetchedAt: json.fetchedAt, posts };
}

/** Reads the snapshot from R2. Returns null when absent or unreadable. */
export async function readInstagramFeed(bucket: R2Bucket): Promise<InstagramFeed | null> {
  const obj = await bucket.get(INSTAGRAM_FEED_KEY);
  if (!obj) return null;
  try {
    return parseInstagramFeed(await new Response(obj.body).json());
  } catch {
    return null;
  }
}
