import { describe, expect, it } from 'vitest';
import { INSTAGRAM_MAX_POSTS, parseBeholdFeed, parseInstagramFeed } from './instagram-feed';

const KEY = `${'a'.repeat(64)}.webp`;

function beholdPost(overrides: Record<string, unknown> = {}) {
  return {
    id: '1',
    mediaType: 'IMAGE',
    permalink: 'https://www.instagram.com/p/abc/',
    prunedCaption: 'Talerz z kaktusem',
    sizes: { medium: { mediaUrl: 'https://behold.pictures/abc', width: 531, height: 700 } },
    ...overrides,
  };
}

describe('parseBeholdFeed', () => {
  it('keeps the fields the grid needs', () => {
    expect(parseBeholdFeed({ posts: [beholdPost({ mediaType: 'VIDEO', altText: 'Alt text' })] })).toEqual([
      {
        permalink: 'https://www.instagram.com/p/abc/',
        imageUrl: 'https://behold.pictures/abc',
        width: 531,
        height: 700,
        alt: 'Alt text',
        isVideo: true,
      },
    ]);
  });

  it('falls back from alt text to the caption, collapsed and truncated', () => {
    const [post] = parseBeholdFeed({ posts: [beholdPost({ prunedCaption: `a\n\n${'b'.repeat(200)}` })] });
    expect(post.alt.startsWith('a b')).toBe(true);
    expect(post.alt.length).toBe(120);
    expect(post.alt.endsWith('…')).toBe(true);
    expect(parseBeholdFeed({ posts: [beholdPost({ prunedCaption: '  ' })] })[0].alt).toBe('');
  });

  it('drops posts it cannot render or must not fetch', () => {
    const feed = {
      posts: [
        beholdPost({ permalink: 'https://evil.example/p/abc/' }),
        beholdPost({ permalink: 'http://www.instagram.com/p/abc/' }),
        beholdPost({ sizes: {} }),
        beholdPost({ sizes: { medium: { mediaUrl: 'https://scontent.cdninstagram.com/x.jpg', width: 1, height: 1 } } }),
        beholdPost({ sizes: { medium: { mediaUrl: 'https://behold.pictures.evil.example/x', width: 1, height: 1 } } }),
        beholdPost({ sizes: { medium: { mediaUrl: 'https://behold.pictures/x', width: 0, height: 700 } } }),
        'junk',
      ],
    };
    expect(parseBeholdFeed(feed)).toEqual([]);
  });

  it('accepts the cdn subdomain and caps the post count', () => {
    const posts = Array.from({ length: 10 }, () =>
      beholdPost({ sizes: { medium: { mediaUrl: 'https://cdn.behold.pictures/x', width: 10, height: 10 } } }),
    );
    expect(parseBeholdFeed({ posts })).toHaveLength(INSTAGRAM_MAX_POSTS);
  });

  it('returns nothing for a malformed feed', () => {
    expect(parseBeholdFeed(null)).toEqual([]);
    expect(parseBeholdFeed({ posts: 'nope' })).toEqual([]);
  });
});

describe('parseInstagramFeed', () => {
  const stored = { permalink: 'https://www.instagram.com/p/abc/', imageKey: KEY, width: 1, height: 1, alt: '', isVideo: false };

  it('keeps valid posts and drops tampered ones', () => {
    const feed = parseInstagramFeed({
      fetchedAt: '2026-12-13T00:00:00.000Z',
      posts: [stored, { ...stored, imageKey: '../secret.json' }, { ...stored, permalink: 'javascript:alert(1)' }],
    });
    expect(feed).toEqual({ fetchedAt: '2026-12-13T00:00:00.000Z', posts: [stored] });
  });

  it('rejects a snapshot without the envelope', () => {
    expect(parseInstagramFeed({ posts: [stored] })).toBeNull();
    expect(parseInstagramFeed('x')).toBeNull();
  });
});
