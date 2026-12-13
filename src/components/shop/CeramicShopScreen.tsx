/* ============================================================
   CeramicShopScreen — /sklep, the ceramics shop.
   The pieces on sale now across all visible families (family order),
   then a card per family linking into its collection page, then every
   listed piece that cannot be bought right now — sold, reserved by an
   open checkout, showroom — each badged with its real state.
   `?rodzina=<slug>` narrows both piece sections to one family.
   Between drops (nothing on sale) the "available" section becomes the
   next-drop signup plus a daily pick of pieces from ended drops.
   Server component; copy comes from the `ceramicShop` namespace.
   ============================================================ */
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import {
  CATEGORIES,
  VISIBLE_CATEGORY_ORDER,
  getPublicProducts,
  isProductListed,
  isProductPurchasable,
} from '@/lib/products';
import { getSoldIds, getShowroomIds } from '@/lib/inventory';
import type { CategorySlug, Product } from '@/lib/types';
import { Icon } from '@/components/ui/Icon';
import { richTags } from '@/components/ui/richTags';
import { showsShopEmptyNotice } from '@/lib/shop-family';
import { CollectionCard } from './CollectionCard';
import { Gallery } from './Gallery';
import { ShopFamilyChips } from './ShopFamilyChips';
import { FooterNewsletterForm } from '@/components/layout/FooterNewsletterForm';

export type CeramicShopFamily = {
  slug: (typeof VISIBLE_CATEGORY_ORDER)[number];
  cover: string | undefined;
  total: number;
  available: number;
};

/**
 * Splits the public catalogue into the pieces on sale now and the ones that
 * cannot be bought right now (sold, reserved by a checkout, showroom), both in
 * family order, plus one summary per visible family. Exported for unit tests.
 *
 * With `family`, both piece lists narrow to that one family (the
 * `?rodzina=<slug>` chip filter); the `families` summaries stay complete so the
 * chip row and the family cards keep every family.
 */
export function summariseCeramicShop(
  products: Product[],
  family?: CategorySlug | null,
): {
  available: Product[];
  unavailable: Product[];
  families: CeramicShopFamily[];
} {
  const available: Product[] = [];
  const unavailable: Product[] = [];
  const families: CeramicShopFamily[] = [];
  for (const slug of VISIBLE_CATEGORY_ORDER) {
    const inFamily = products.filter((p) => p.category === slug);
    if (inFamily.length === 0) continue;
    const onSale = inFamily.filter(isProductPurchasable);
    families.push({ slug, cover: inFamily[0]?.image, total: inFamily.length, available: onSale.length });
    if (family && family !== slug) continue;
    available.push(...onSale);
    unavailable.push(...inFamily.filter((p) => !isProductPurchasable(p)));
  }
  return { available, unavailable, families };
}

/** How many ended-drop pieces /sklep shows between drops. */
export const ARCHIVE_PICK_COUNT = 12;

/**
 * Pieces of ended drops for the between-drops shop: a shuffle that changes once
 * a day (UTC), so a refresh does not reshuffle the page. Unsold pieces get the
 * showroom badge — they cannot be bought, so the tile must not offer a cart.
 */
export function pickArchivePieces(
  products: Product[],
  day: string = new Date().toISOString().slice(0, 10),
): Product[] {
  // FNV-1a over `day:id` — a stable per-day order without storing anything.
  const rank = (id: string) => {
    let h = 2166136261;
    for (const c of `${day}:${id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  return products
    .filter((p) => p.dropTier === 'archive')
    .sort((a, b) => rank(a.id) - rank(b.id))
    .slice(0, ARCHIVE_PICK_COUNT)
    .map((p) => (p.sold ? p : { ...p, showroom: true }));
}

/**
 * Public catalogue with the live sold/showroom overlay applied — same
 * best-effort contract as CollectionScreen: an inventory outage must not take
 * the shop down; checkout's reserve_pieces is the real double-sale guard.
 */
export async function loadCeramicShopProducts(): Promise<Product[]> {
  const [base, soldIds, showroomIds] = await Promise.all([
    getPublicProducts(),
    getSoldIds().catch(() => [] as string[]),
    getShowroomIds().catch(() => [] as string[]),
  ]);
  const sold = new Set(soldIds);
  const showroom = new Set(showroomIds);
  // The shop lists the active drop only; ended drops live on /showroom.
  return base.filter(isProductListed).map((p) => {
    const merged = sold.has(p.id) ? { ...p, sold: true } : p;
    return showroom.has(p.id) ? { ...merged, showroom: true } : merged;
  });
}

export async function CeramicShopScreen({
  products,
  family = null,
  archive = [],
  availabilityUnknown = false,
}: {
  products: Product[];
  /** Validated `?rodzina=` slug, or null for the whole shop. */
  family?: CategorySlug | null;
  /** Ended-drop pieces shown between drops (`pickArchivePieces`). */
  archive?: Product[];
  /** Sale state could not be read (Supabase outage): a drop may be live, so
      never announce the next one. Its own signal — an empty list can't tell. */
  availabilityUnknown?: boolean;
}) {
  const t = await getTranslations();
  const { available, unavailable, families } = summariseCeramicShop(products, family);
  const betweenDrops = showsShopEmptyNotice(family, available.length);

  return (
    <>
      <section className="shop-head">
        <div className="shop-head-inner">
          <div>
            <div className="eyebrow">{t('ceramicShop.eyebrow')}</div>
            <h1>{t.rich('ceramicShop.title', richTags)}</h1>
            <p className="lead">{t('ceramicShop.lead')}</p>
          </div>
          {!betweenDrops && <ShopFamilyChips families={families} active={family} showAll />}
        </div>
      </section>

      {betweenDrops ? (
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
                <FooterNewsletterForm placement="shop_empty" />
              </div>
            </section>
          )}
          {archive.length > 0 && (
            <section className="section ceramic-shop-archive" data-testid="ceramic-shop-archive">
              <div className="section-inner">
                <h2 className="gallery-group-head">{t('ceramicShop.archiveTitle')}</h2>
              </div>
              <Gallery products={archive} listId="sklep-archive" filterable={false} />
              <div className="ceramic-shop-archive-cta">
                <Link className="btn btn-ghost" href="/showroom">{t('ceramicShop.archiveCta')}</Link>
              </div>
            </section>
          )}
        </>
      ) : (
        <section className="section ceramic-shop-available" data-testid="ceramic-shop-available">
          <div className="section-inner">
            {/* Owner-approved copy: the count is appended only while a family is
                chosen, e.g. "Dostępne teraz (47)"; the unfiltered heading stays
                exactly as written. */}
            <h2 className="gallery-group-head">
              {family
                ? t('ceramicShop.availableTitleFiltered', { count: available.length })
                : t('ceramicShop.availableTitle')}
            </h2>
          </div>
          {available.length > 0 && (
            <div className="shop-hint">
              <span className="ic"><Icon name="check" /></span>
              <p>{t.rich('collection.hint', richTags)}</p>
            </div>
          )}
          {/* Purchasable only — sold/reserved pieces get their own section below
              the family cards. No status filter here: a stored "sold" view must
              not narrow /sklep. The list id names the filtered family so
              `view_item_list`/`select_item` show which chips sell. */}
          {available.length > 0 && (
            <Gallery
              products={available}
              listId={family ? `sklep-${family}` : 'sklep'}
              filterable={false}
            />
          )}
        </section>
      )}

      {families.length > 0 && (
        <section className="section collections-hub" data-testid="ceramic-shop-families">
          <div className="section-inner">
            <h2 className="gallery-group-head">{t('ceramicShop.familiesTitle')}</h2>
            <div className="collections-hub-grid">
              {families.map((f) =>
                f.cover ? (
                  <CollectionCard
                    key={f.slug}
                    href={`/${f.slug}`}
                    name={t(CATEGORIES[f.slug].nameKey)}
                    image={f.cover}
                    countLabel={t('ceramicShop.familyCount', { count: f.total, available: f.available })}
                    sizes="(min-width:1101px) 25vw, (min-width:561px) 33vw, 50vw"
                  />
                ) : null,
              )}
            </div>
          </div>
        </section>
      )}

      {unavailable.length > 0 && (
        <section className="section ceramic-shop-unavailable" data-testid="ceramic-shop-unavailable">
          <div className="section-inner">
            <h2 className="gallery-group-head">{t('ceramicShop.unavailableTitle')}</h2>
          </div>
          <Gallery products={unavailable} listId="sklep-unavailable" filterable={false} />
        </section>
      )}
    </>
  );
}
