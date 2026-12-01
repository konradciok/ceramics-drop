'use client';

/* ============================================================
   CartAddOns — "add to the same parcel" (plan B5).
   Delivery is one fee per parcel, so the cart offers up to three small
   pieces from other families right under the cart lines. The server sends
   the candidates (cartAddOnCandidates); this island picks what to show from
   them on every render, against the cart and fresh inventory.
   ============================================================ */
import { useEffect, useId, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useCurrency } from '@/components/currency/CurrencyProvider';
import { currencyFormatter } from '@/lib/format';
import { priceOfCurrency } from '@/lib/pricing';
import { srcSet } from '@/lib/images';
import { CATEGORIES, productDisplayName } from '@/lib/products';
import { buildViewItemListEvent, pushDataLayer } from '@/lib/analytics';
import { CART_ADDONS_LIST_ID, cartAddOnsAllowed, pickCartAddOns } from '@/lib/cart-addons';
import type { CategorySlug, Product } from '@/lib/types';
import { useCartToggle } from './AddToCartButton';

const LIST_OPTS = { itemListId: CART_ADDONS_LIST_ID, itemListName: CART_ADDONS_LIST_ID } as const;

type Props = {
  candidates: readonly Product[];
  /** Every id in the cart store. */
  cartIds: readonly string[];
  /** Families of the resolved ceramic cart lines. */
  cartFamilies: ReadonlySet<CategorySlug>;
  /** Fresh /api/inventory ids; null until loaded (nothing renders before). */
  availableIds: ReadonlySet<string> | null;
  /**
   * Whether this cart visit already sent the strip's view_item_list. Owned by
   * the caller: the strip unmounts while a checkout POST is in flight and
   * mounts again if it fails, which would reset a flag kept in here.
   */
  impressionSent: boolean;
  onImpression: () => void;
  /**
   * Called after the LAST card was added, when the strip has nothing left to
   * focus: the caller moves focus to the new cart line.
   */
  onAddedLast?: (id: string) => void;
  /**
   * Amount still missing to free delivery, in the display currency (B6).
   * Absent without a threshold or once it is reached: then the strip ranks
   * cheapest-first as before.
   */
  remaining?: number;
};

export function CartAddOns({ candidates, cartIds, cartFamilies, availableIds, remaining, impressionSent, onImpression, onAddedLast }: Props) {
  const t = useTranslations();
  const currency = useCurrency();
  const { fmt, code: analyticsCurrency } = currencyFormatter(currency);
  const headingId = useId();
  const listRef = useRef<HTMLUListElement>(null);

  // Cheap (a few dozen candidates at most), so recomputed every render; the
  // effects below key on `pickKey`, not on the array.
  const cartIdSet = new Set(cartIds);
  // A piece added from the strip has no resolved cart line for a moment
  // (useCartLines 'refreshing'); count its family from the candidates at
  // once, so the ranking does not shift again when the line lands (that
  // would unmount the card that just received focus).
  const families = new Set(cartFamilies);
  for (const p of candidates) if (cartIdSet.has(p.id)) families.add(p.category);
  const picks =
    availableIds !== null && cartAddOnsAllowed(cartIds)
      ? pickCartAddOns(candidates, {
          cartIds: cartIdSet,
          cartFamilies: families,
          availableIds,
          priceOf: (p) => priceOfCurrency(p, currency),
          remaining,
        })
      : [];
  const pickKey = picks.map((p) => p.id).join('|');

  // view_item_list once per cart visit, on the first non-empty pick — not on
  // every refill after an add, nor again after a remount. The local ref covers
  // the render between this push and the caller's state update.
  const viewSent = useRef(false);
  useEffect(() => {
    if (impressionSent || viewSent.current || picks.length === 0) return;
    viewSent.current = true;
    onImpression();
    pushDataLayer(
      buildViewItemListEvent(picks, {
        ...LIST_OPTS,
        currency: analyticsCurrency,
        itemPrices: picks.map((p) => priceOfCurrency(p, currency)),
      }),
    );
    // Once per mount, at the first non-empty pick; currency is captured then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickKey]);

  // The tapped card unmounts, so focus must move somewhere that stays: the
  // card now at the same position, else (strip gone) the new cart line.
  const pendingFocus = useRef<{ index: number; id: string } | null>(null);
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[data-testid="cart-addon-add"]');
    if (buttons && buttons.length > 0) {
      buttons[Math.min(pending.index, buttons.length - 1)]?.focus();
    } else {
      onAddedLast?.(pending.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the pick changes after an add
  }, [pickKey]);

  if (picks.length === 0) return null;

  return (
    <section className="cart-section cart-addons" data-testid="cart-addons" aria-labelledby={headingId}>
      <h2 id={headingId} className="cart-section-label">{t('cart.addons.title')}</h2>
      <p className="cart-addons-lead">{t('cart.addons.lead')}</p>
      <ul className="cart-addons-list edge-fade-x" ref={listRef}>
        {picks.map((p, index) => {
          const name = productDisplayName(p, t(`product.${CATEGORIES[p.category].singularKey}` as Parameters<typeof t>[0]));
          return (
            <AddOnCard
              key={p.id}
              product={p}
              name={name}
              price={fmt(priceOfCurrency(p, currency))}
              onAdded={() => { pendingFocus.current = { index, id: p.id }; }}
            />
          );
        })}
      </ul>
    </section>
  );
}

/** One card — its own component so each piece gets its own cart-toggle hook. */
function AddOnCard({
  product,
  name,
  price,
  onAdded,
}: {
  product: Product;
  name: string;
  price: string;
  onAdded: () => void;
}) {
  const t = useTranslations();
  const { inCart, toggle } = useCartToggle(product, LIST_OPTS);
  const href = `/${product.category}/${product.id}`;
  return (
    <li className="cart-addon" data-testid="cart-addon" data-product-id={product.id}>
      <Link href={href} className="cart-addon-thumb" aria-label={name} tabIndex={-1}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={product.image} srcSet={srcSet(product.image)} sizes="(min-width:561px) 240px, 72px" alt="" loading="lazy" />
      </Link>
      <div className="cart-addon-body">
        <Link href={href} className="cart-addon-name">{name}</Link>
        {product.measure && <span className="cart-addon-measure">{product.measure}</span>}
        <span className="cart-addon-price" data-testid="cart-addon-price">{price}</span>
      </div>
      <button
        type="button"
        className="btn btn-ghost cart-addon-add"
        data-testid="cart-addon-add"
        aria-label={t('cart.addons.addLabel', { name })}
        onClick={() => {
          // A card never shows a piece already in the cart; the guard keeps
          // a double tap from toggling it back out.
          if (inCart) return;
          onAdded();
          toggle();
        }}
      >
        {t('cart.addons.add')}
      </button>
    </li>
  );
}
