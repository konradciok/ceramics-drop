'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useCart } from '@/store/cart';
import { Icon } from '@/components/ui/Icon';
import { useCurrency } from '@/components/currency/CurrencyProvider';
import { currencyFormatter } from '@/lib/format';
import { priceOfCurrency } from '@/lib/pricing';
import { CATEGORIES, productDisplayName } from '@/lib/products';
import { dropName } from '@/lib/drop-visibility';
import {
  buildAddToCartEvent,
  buildRemoveFromCartEvent,
  buildViewItemEvent,
  pushDataLayer,
} from '@/lib/analytics';
import { srcSet } from '@/lib/images';
import type { Product } from '@/lib/types';

type Props = {
  /** Available (unsold) pieces the lightbox can page through. */
  products: Product[];
  /** Index into `products`, or null when closed. */
  index: number | null;
  onClose: () => void;
  onStep: (delta: number) => void;
  /** The element that triggered opening; focus returns here on close. */
  triggerRef: React.RefObject<HTMLElement | null>;
};

/** Product detail popup with keyboard, swipe, and focus-trap support. */
export function Lightbox({ products, index, onClose, onStep, triggerRef }: Props) {
  const t = useTranslations();
  const currency = useCurrency();
  const { fmt, code: analyticsCurrency } = currencyFormatter(currency);
  const ids = useCart((s) => s.ids);
  const add = useCart((s) => s.add);
  const remove = useCart((s) => s.remove);

  const open = index !== null;
  const product = open ? products[index] : undefined;
  const inCart = product ? ids.includes(product.id) : false;

  const cat = product ? CATEGORIES[product.category] : undefined;
  const name = cat ? t(`product.${cat.singularKey}`) : '';
  const displayName = product ? productDisplayName(product, name) : '';
  const rawNotes = product ? (t.raw(`notes.${product.category}`) as unknown) : undefined;
  const note = product && Array.isArray(rawNotes) ? (rawNotes[product.noteIndex] as string) ?? '' : '';

  // Images for this piece: primary + any merged second photos (gallery).
  const images = product ? [product.image, ...(product.gallery ?? [])] : [];
  const [imgIndex, setImgIndex] = useState(0);
  // Reset to the primary photo whenever the lightbox pages to another piece —
  // adjust-state-during-render pattern (no effect) so it stays in sync with `index`.
  const [imgFor, setImgFor] = useState(index);
  if (index !== imgFor) {
    setImgFor(index);
    setImgIndex(0);
  }
  const currentImage = images[imgIndex] ?? product?.image ?? '';

  // Photos are either 4:5 (portrait) or 1:1 (square). Measure the loaded image's
  // natural ratio and shape the box to match so the piece is shown in full —
  // never cropped to a fixed frame (CLAUDE.md: preserve original proportions).
  const [imgRatio, setImgRatio] = useState<number | null>(null);
  // Drop the previous photo's ratio the instant the active image changes (paging
  // pieces, gallery dots, reopen) so the box falls back to the CSS default until
  // the new image's onLoad measures it — same adjust-state-during-render pattern.
  const [ratioFor, setRatioFor] = useState(currentImage);
  if (currentImage !== ratioFor) {
    setRatioFor(currentImage);
    setImgRatio(null);
  }

  const cardRef = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);

  // Analytics: fire view_item on each index change
  useEffect(() => {
    if (!product) return;
    pushDataLayer(
      buildViewItemEvent(product, {
        index: index ?? undefined,
        itemListId: product.category,
        itemListName: product.category,
        currency: analyticsCurrency,
        priceOverride: priceOfCurrency(product, currency),
      }),
    );
  }, [index, product]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard (Escape) + scroll lock + focus management
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); handleClose(); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); onStep(-1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); onStep(1); return; }
      // Focus trap
      if (e.key !== 'Tab' || !cardRef.current) return;
      const focusable = cardRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      const els = Array.from(focusable);
      if (els.length === 0) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);

    // Move focus into the card
    requestAnimationFrame(() => {
      const firstBtn = cardRef.current?.querySelector<HTMLElement>('button');
      firstBtn?.focus();
    });

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
    // handleClose is stable (defined below with useCallback pattern via ref)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function handleClose() {
    onClose();
    // Return focus to the triggering tile button
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  return (
    <>
      <div className={`lb-scrim${open ? ' open' : ''}`} onClick={handleClose} />
      <div
        className={`lb${open ? ' open' : ''}`}
        onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
        {...(open
          ? { role: 'dialog', 'aria-modal': 'true', 'aria-label': displayName }
          : { 'aria-hidden': 'true' }
        )}
      >
        {product && (
          <div ref={cardRef} className="lb-card">
            <div
              className="lb-img"
              // The ratio goes in as a custom property, not an inline aspect-ratio:
              // only the single-column (<861px) layout shapes the box to it. On the
              // two-column desktop grid an inline 1/1 widened the photo column and
              // squeezed .lb-body until Add to cart was clipped (site.css § LIGHTBOX).
              style={imgRatio ? ({ '--lb-img-ratio': String(imgRatio) } as CSSProperties) : undefined}
              // Touch-only swipe: gated on pointerType to avoid accidental mouse drags
              onPointerDown={(e) => {
                if (e.pointerType !== 'touch') return;
                if ((e.target as HTMLElement).closest('button')) return;
                pointerStart.current = { x: e.clientX, y: e.clientY };
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerUp={(e) => {
                if (e.pointerType !== 'touch' || !pointerStart.current) return;
                const dx = e.clientX - pointerStart.current.x;
                const dy = e.clientY - pointerStart.current.y;
                pointerStart.current = null;
                if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
                  const dir = dx < 0 ? 1 : -1;
                  // On a multi-photo piece, swipe pages the gallery first; only
                  // step to the prev/next piece once at the gallery's edge.
                  const nextImg = imgIndex + dir;
                  if (images.length > 1 && nextImg >= 0 && nextImg < images.length) {
                    setImgIndex(nextImg);
                  } else {
                    onStep(dir);
                  }
                }
              }}
              onPointerCancel={() => { pointerStart.current = null; }}
            >
              <button className="lb-close" onClick={handleClose} aria-label={t('aria.close')}>
                <Icon name="close" />
              </button>
              <button className="lb-nav lb-prev" onClick={() => onStep(-1)} aria-label={t('aria.prev')}>
                <Icon name="chevron-left" />
              </button>
              <button className="lb-nav lb-next" onClick={() => onStep(1)} aria-label={t('aria.next')}>
                <Icon name="chevron-right" />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={currentImage}
                src={currentImage}
                srcSet={srcSet(currentImage)}
                sizes="(min-width:861px) min(50vw, 460px), 100vw"
                alt={displayName}
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  if (el.naturalWidth && el.naturalHeight) setImgRatio(el.naturalWidth / el.naturalHeight);
                }}
              />
              {images.length > 1 && (
                <div className="lb-dots">
                  {images.map((img, i) => (
                    <button
                      key={img}
                      className={`lb-dot${i === imgIndex ? ' active' : ''}`}
                      onClick={(e) => { e.stopPropagation(); setImgIndex(i); }}
                      aria-label={`${t('aria.photo')} ${i + 1}`}
                      aria-current={i === imgIndex}
                    />
                  ))}
                </div>
              )}
            </div>
            <div className="lb-body">
              <div className="eyebrow lb-eyebrow">
                {cat ? [t(cat.nameKey), dropName(t, product.dropId)].filter(Boolean).join(' — ') : ''}
              </div>
              <h3>{product.title ? product.title : <>{name} <em>Nº {product.num}</em></>}</h3>
              <div className="lb-price">{fmt(priceOfCurrency(product, currency))}</div>
              <p className="lb-note">{note}</p>
              <div className="lb-specs">
                <div className="lb-spec">
                  <span className="k">{t('lightbox.specDims')}</span>
                  <span className="v">{`${t('lightbox.approx')} ${product.measure}`}</span>
                </div>
                <div className="lb-spec">
                  <span className="k">{t('lightbox.specTech')}</span>
                  <span className="v">{t('lightbox.specTechVal')}</span>
                </div>
                <div className="lb-spec">
                  <span className="k">{t('lightbox.specCopy')}</span>
                  <span className="v">{t('lightbox.specCopyVal')}</span>
                </div>
                <div className="lb-spec">
                  <span className="k">{t('lightbox.specUse')}</span>
                  <span className="v">{t('lightbox.specUseVal')}</span>
                </div>
              </div>
              <button
                className={`btn btn-primary lb-add${inCart ? ' in' : ''}`}
                data-testid="ceramic-add"
                onClick={() => {
                  const wasPresent = useCart.getState().ids.includes(product.id);
                  if (inCart) { remove(product.id); } else { add(product.id); }
                  const isPresent = useCart.getState().ids.includes(product.id);
                  if (wasPresent !== isPresent) {
                    const analyticsOpts = { currency: analyticsCurrency, itemPrices: [priceOfCurrency(product, currency)] };
                    pushDataLayer(isPresent ? buildAddToCartEvent(product, analyticsOpts) : buildRemoveFromCartEvent(product, analyticsOpts));
                  }
                }}
              >
                {inCart ? t('lightbox.in') : t('lightbox.add')}
                <Icon name={inCart ? 'check' : 'arrow'} className="btn-arrow" />
              </button>
              <Link
                href={`/${product.category}/${product.id}`}
                className="lb-permalink"
              >
                {t('lightbox.permalink')}
              </Link>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
