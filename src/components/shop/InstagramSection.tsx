import { getCloudflareContext } from '@opennextjs/cloudflare';
import { getTranslations } from 'next-intl/server';
import { SectionHead } from '@/components/ui/SectionHead';
import { richTags } from '@/components/ui/richTags';
import { Icon } from '@/components/ui/Icon';
import { readInstagramFeed, type InstagramPost } from '@/lib/instagram-feed';
import { siteMediaUrl } from '@/lib/site-media';
import { STUDIO } from '@/lib/site';

/** The cron-synced snapshot; any failure (no R2 binding locally, no snapshot yet) shows no grid. */
async function loadPosts(): Promise<InstagramPost[]> {
  try {
    const feed = await readInstagramFeed(getCloudflareContext().env.PRINT_ASSETS);
    return feed?.posts ?? [];
  } catch {
    return [];
  }
}

/**
 * Homepage Instagram band: the latest posts from @anna.ciok.art as a native
 * grid (images served from our own R2, so no third-party request and no
 * consent gate), closed by a "Follow me on Instagram" link to the profile.
 */
export async function InstagramSection() {
  const [t, posts] = await Promise.all([getTranslations('home'), loadPosts()]);

  return (
    <section className="section home-instagram reveal" data-testid="home-instagram">
      <div className="section-inner">
        <SectionHead eyebrow={t('igEyebrow')} title={t.rich('igTitle', richTags)} />
        {posts.length > 0 && (
          <ul className="ig-grid">
            {posts.map((post) => (
              <li key={post.permalink}>
                <a className="ig-tile" href={post.permalink} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- site convention: native <img>, not next/image */}
                  <img
                    src={siteMediaUrl(post.imageKey)}
                    alt={post.alt || t('igPostAlt')}
                    width={post.width}
                    height={post.height}
                    loading="lazy"
                    decoding="async"
                  />
                  {post.isVideo && <span className="ig-tile-play" aria-hidden="true">▶</span>}
                </a>
              </li>
            ))}
          </ul>
        )}
        <div className="ig-follow">
          <a className="btn btn-primary" href={STUDIO.instagram} target="_blank" rel="noopener noreferrer">
            <span>{t('igFollowCta')}</span> <Icon name="arrow" className="btn-arrow" />
          </a>
        </div>
      </div>
    </section>
  );
}
