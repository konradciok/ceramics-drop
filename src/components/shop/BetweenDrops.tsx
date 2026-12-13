/* ============================================================
   BetweenDrops — what /sklep and a collection page show when
   nothing is on sale: the next-drop signup (or the availability
   error during a sale-state outage, when a drop may be live),
   then a daily pick of ended-drop pieces and a link to /showroom.
   Server component.
   ============================================================ */
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { Product } from '@/lib/types';
import { FooterNewsletterForm, type NewsletterPlacement } from '@/components/layout/FooterNewsletterForm';
import { Gallery } from './Gallery';

export async function BetweenDrops({
  archive,
  availabilityUnknown,
  placement,
  listId,
}: {
  /** Ended-drop pieces (`pickArchivePieces`). */
  archive: Product[];
  /** Sale state could not be read: never announce the next drop. */
  availabilityUnknown: boolean;
  placement: NewsletterPlacement;
  /** Analytics list id of the archive grid. */
  listId: string;
}) {
  const t = await getTranslations();
  return (
    <>
      {availabilityUnknown ? (
        <section className="section" data-testid="ceramic-shop-availability-error">
          <div className="section-inner">
            <p className="shop-empty">{t('ceramics.availabilityError')}</p>
          </div>
        </section>
      ) : (
        <section className="section drop-list-band" data-testid="ceramic-shop-between-drops">
          <div className="section-inner drop-list-band-inner">
            <div>
              <h2 className="section-title">{t('newsletter.nextDropHeading')}</h2>
              <p className="lead">{t('ceramicShop.availableEmpty')}</p>
            </div>
            <FooterNewsletterForm placement={placement} />
          </div>
        </section>
      )}
      {archive.length > 0 && (
        <section className="section ceramic-shop-archive" data-testid="ceramic-shop-archive">
          <div className="section-inner">
            <h2 className="gallery-group-head">{t('ceramicShop.archiveTitle')}</h2>
          </div>
          <Gallery products={archive} listId={listId} filterable={false} />
          <div className="ceramic-shop-archive-cta">
            <Link className="btn btn-ghost" href="/showroom">{t('ceramicShop.archiveCta')}</Link>
          </div>
        </section>
      )}
    </>
  );
}
