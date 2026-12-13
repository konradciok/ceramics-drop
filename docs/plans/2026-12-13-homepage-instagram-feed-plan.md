# Homepage Instagram feed + "Follow me on Instagram" (2026-12-13)

**Status:** active — implemented (D1 before the contact band, D2 Behold, D3 6 posts); remaining: owner setup below · **Owner:** Konrad

Goal: near the end of the homepage, a grid of the latest posts from
[@anna.ciok.art](https://www.instagram.com/anna.ciok.art/), closed by a
**Follow me on Instagram** button. It must not slow the homepage, add a
cookie banner obligation, or break the page when Instagram is down.

## Research summary (2026-12)

| Option | How it works | Verdict |
|---|---|---|
| **Official Instagram embed** (`<blockquote class="instagram-media">` + `embed.js`) | One iframe per post. Instagram has no official *profile grid* embed. | ✗ Heavy (one iframe and script per post), layout shift, not styleable, sets Meta cookies → needs a consent gate (two-click placeholder) for EU visitors. |
| **Widget SaaS** (Elfsight, SnapWidget, Behold widget) | Third-party `<script>` renders the feed in the browser. | ✗ Third-party JS on the most important page, CSP additions, consent questions, free tiers show vendor branding. |
| **Instagram API with Instagram Login** (Meta Graph, `graph.instagram.com/me/media`) | Our server pulls the posts. | ✓ Full control, but we own a Meta app, a 60-day long-lived token that must be refreshed (`refresh_access_token`, token ≥ 24 h old), and image URLs on `cdninstagram.com` that **expire** (signed `oe=` param, hours to days) → images must be rehosted. Needs a Business/Creator account. The old Basic Display API is dead (Dec 2024). |
| **Behold JSON feed** (`https://feeds.behold.so/<id>`) | Behold owns the Meta app and token refresh; we fetch plain JSON. | ✓ **Recommended for v1.** Free plan: 1 feed, 6 posts, updated daily, 1,200 feed requests/month (we use ~30, see below), no branding in the JSON. Each post has `permalink`, `mediaType`, `caption`, `altText`, and `sizes.{small,medium,large,full}` (webp, on Behold's CDN). Starter $10/mo if we ever need more posts or hourly updates. |
| **Static curated grid** | Pick 6 photos by hand, commit them. | Fallback if the owner does not want any integration. Not live. |

Key constraint: **Instagram has no "follow" widget or API.** The button is a
link to the profile; on phones it opens the Instagram app, which is the best
follow flow there is.

## Recommended design

Server-side sync, native rendering. No third-party request from the
visitor's browser → no consent gate, no CSP change, no privacy-policy change.

```
cron (worker.ts, every 15 min; acts only when snapshot > 24 h old)
  └─ syncInstagramFeed(env)
       1. GET BEHOLD_FEED_URL                       (~1 feed request/day)
       2. for each post: download sizes.medium (≤700 px webp)
          → R2 PRINT_ASSETS at site-media/<sha256>.webp (skip if present)
       3. write site-media/instagram-feed.json  { fetchedAt, posts[] }
homepage (server component)
  └─ readInstagramFeed()  → R2 get, parse; any failure → null
  └─ <InstagramSection posts={…} />  images via siteMediaUrl() → /api/media/<key>
```

Why this shape:

- **Free-plan view limit is safe.** Fetching Behold on every homepage render
  would burn the 1,200 views/month in days, and there is no persistent Next
  data cache on this deploy (AGENTS.md § Deployment). The cron does ~30
  requests/month.
- **Images rehosted** through the existing site-media path (`/api/media`,
  `SITE_MEDIA_KEY_RE` = sha256 + ext), so no expiring URLs, no visitor IP
  sent to Behold or Meta, and CSP stays `img-src 'self'`.
- **Swappable source.** Only step 1 knows about Behold. Moving to the Meta API
  later replaces that one fetch (plus token storage/refresh) and nothing else.
- **Fail-soft.** Sync failure keeps the last snapshot. No snapshot → the
  section renders the heading + Follow button only. The homepage never
  throws because of Instagram (same `.catch(() => …)` pattern as
  `loadCeramicShopProducts`).

### Section UI

- Placement: after **EDITORIAL**, before the **CONTACT BAND** in
  `src/app/[locale]/page.tsx` (owner decision D1).
- `SectionHead`: eyebrow "Instagram", title `@anna.ciok.art` (with
  `richTags`).
- Grid of 6 tiles at 3:4 (3×2 desktop, 2×3 mobile), the ratio of
  Instagram's own profile grid (the real feed is all portrait, 525–565×700).
  Each tile is an `<a>` to the post `permalink` (`target="_blank"
  rel="noopener noreferrer"`), native `<img loading="lazy" decoding="async">`
  with explicit `width`/`height` (no CLS), `object-fit: cover`. These are
  social posts, so the product-photo "never crop" rule does not apply.
- `alt`: Behold `altText`, else the first ~100 chars of `prunedCaption`, else
  a generic localised "Instagram post by Anna Ciok".
- Reels/videos: show the still from `sizes` (Behold gives video stills there),
  with a small play icon. No video playback on our side.
- Closing CTA: `btn btn-primary` "Follow me on Instagram" →
  `STUDIO.instagram` from `src/lib/site.ts`, with the existing `Icon`.
- CSS colocated in the homepage stylesheet, token-driven (`--gut`,
  `--section-y`, `--r-*`).

## Work breakdown (one PR, `feat:`)

1. **`src/lib/instagram-feed.ts`**: snapshot type, `normaliseBeholdFeed(json)`
   (validates the untrusted JSON: drops posts with no usable size, caps at 6,
   only `https://` permalinks on `instagram.com`), `readInstagramFeed(bucket)`.
   Unit test: `instagram-feed.test.ts` (valid feed, missing sizes, junk JSON,
   non-instagram permalink).
2. **`src/server/instagram-sync.ts`**: `syncInstagramFeed(env)`: staleness
   check, fetch with timeout, download + sha256 + R2 put, write snapshot. Unit
   test with mocked `fetch` and an in-memory bucket.
3. **`worker.ts`**: add the sweep to `scheduled()` with the same
   `.catch → captureWorkerAlert` pattern, level `warning`, so a dead feed is
   visible but not paging.
4. **`src/components/home/InstagramSection.tsx`** + CSS; wire into
   `page.tsx`.
5. **Copy** in `messages/{pl,en,es,de}.json`: `home.igEyebrow`,
   `home.igTitle`, `home.igFollowCta`, `home.igPostAlt`. PL "Obserwuj mnie na
   Instagramie", EN "Follow me on Instagram", ES "Sígueme en Instagram", DE
   "Folge mir auf Instagram". Check `src/i18n/messages.test.ts` passes.
6. **Config**: `BEHOLD_FEED_URL` runtime secret (not in the public
   `wrangler.jsonc`) + `.env.example` (`scripts/env-example-completeness.test.ts` enforces it).
   With the var unset, sync is a no-op and the section shows only the CTA.
7. **Analytics (optional)**: push a `dataLayer` event `instagram_click`
   (`location: 'home_grid' | 'home_follow'`) and add it to
   `docs/analytics-stack.md`.
8. **Docs**: one line in `docs/STATUS.md` and in
   `docs/agent-context/storefront-surfaces.md`.
9. `npm run lint && npm run typecheck && npm run test`; check the page in
   `npm run preview:cf`. To fire the cron locally, Wrangler must run with
   `--test-scheduled`, then
   `curl "http://localhost:8787/__scheduled?cron=*/15+*+*+*+*"`.

## Owner setup (before deploy)

1. Confirm @anna.ciok.art is a **Business or Creator** account (Behold and
   the Meta API both require it).
2. Create a Behold account, connect Instagram, create a feed (6 posts, images
   and reels). Copy the feed URL.
3. Set `BEHOLD_FEED_URL` as a **secret**: `npx wrangler secret put BEHOLD_FEED_URL`
   (or Workers → Settings → Variables → type *Secret*). A plain-text dashboard
   variable is wiped by the next `wrangler deploy`, and `wrangler.jsonc` is
   public (anyone could burn the feed's monthly views).

## Owner decisions

- **D1 placement:** before the contact band (recommended: the contact band
  stays the page's closing line) or as the very last section?
- **D2 source:** Behold free (recommended for v1) vs. our own Meta app
  (no vendor, more upkeep: app setup, token refresh every < 60 days).
- **D3 post count:** 6 (free plan) or 9/12 (Behold Starter, $10/mo).

## Sources

- Meta: [Instagram Platform changelog](https://developers.facebook.com/docs/instagram-platform/changelog),
  [Basic Display API retirement](https://developers.facebook.com/blog/post/2024/09/04/update-on-instagram-basic-display-api),
  [Business Login for Instagram](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login),
  [Refresh access token](https://developers.facebook.com/documentation/instagram-platform/reference/refresh_access_token)
- Behold: [pricing](https://behold.so/pricing), [JSON feeds](https://behold.so/docs/json-feeds), [React/Next widget](https://behold.so/docs/react/)
- Expiring Instagram CDN URLs: [iframely](https://iframely.com/help/015914-how-to-deal-with-expiring-images-of-tik-tok-and-instagram),
  [DEV: pre-signed URL expiry](https://dev.to/alex97po/pre-signed-url-expiry-how-to-detect-when-your-media-urls-will-break-4g74)
- Consent-gated embeds: [Lonely Planet: third-party embeds & OneTrust](https://www.lonelyplanet.com/docs/development-patterns/onetrust-consent-cookies/)
