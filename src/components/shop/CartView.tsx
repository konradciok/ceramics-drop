'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { Elements } from '@stripe/react-stripe-js';
import { getStripe, STRIPE_APPEARANCE } from '@/lib/stripe-client';
import { useCart } from '@/store/cart';
import {
  HOLD_TTL_MS, forgetHeldAttempt, forgetOpenOrder, readHeldAttempt, readOpenOrder, rememberHeldAttempt, rememberOpenOrder,
} from '@/lib/open-order';
import { CATEGORIES, registryProductById, isCategoryHidden, productDisplayName } from '@/lib/products';
import type { CategorySlug, Product } from '@/lib/types';
import type { CartLine } from '@/lib/cart-lines-server';
import { useCartLines } from '@/lib/use-cart-lines';
import { isGiftCardToken } from '@/lib/gift-cards';
import { MAX_CERAMIC_PIECES_PER_ORDER } from '@/lib/cart-limits';
import { useCurrency } from '@/components/currency/CurrencyProvider';
import { toChargeableCurrency } from '@/lib/currency';
import { currencyFormatter } from '@/lib/format';
import { richTags } from '@/components/ui/richTags';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { useStripUrlParams } from '@/lib/use-strip-url-token';
import {
  analyticsItemsForIds,
  buildAddToCartEvent,
  buildEngagementEvent,
  buildRemoveFromCartEvent,
  buildViewCartEventFromItems,
  pushDataLayer,
} from '@/lib/analytics';
import {
  forgetRememberedCheckout,
  pushCheckoutStartedItemsOnce,
  rememberCheckoutForReturn,
} from '@/lib/checkout-analytics';
import { collectMarketingCookies } from '@/lib/marketing/client-cookies';
import { sha256Hex } from '@/lib/marketing/hash';
import { srcSet } from '@/lib/images';
import { priceOfCurrency, shippingOfCurrency, CHECKOUT_DELIVERY_METHODS, COURIER_ENABLED, STUDIO_PICKUP_ENABLED, type DeliveryMethod } from '@/lib/pricing';
import { DELIVERY_COUNTRY_COOKIE, type DestinationCountry } from '@/lib/delivery/destinations';
import { formatPlPostCode } from '@/lib/delivery/post-code';
import type { CheckoutDestinationOption } from '@/lib/shipping-rates/delivery-rates';
import {
  attemptIdentityKey,
  cartSummaryAmounts,
  cartShippingEstimate,
  checkoutPreBodyError,
  parsePromoRule,
  resolveConfirmedAmounts,
  readSentMarketingOptIn,
  rememberSentMarketingOptIn,
  shouldKeepAttemptIdOnCatch,
  type CheckoutAmounts,
} from '@/lib/checkout-client';
import { useMounted } from '@/lib/use-mounted';
import {
  invalidDeliveryFields,
  phonePlaceholder,
  suggestEmailDomain,
  validateDeliveryForm,
  type DeliveryField,
} from '@/lib/checkout-delivery-form';
import { CheckoutForm } from './CheckoutForm';
import { PurchaseAssurance } from './PurchaseAssurance';
import { MarketingOptInCheckbox } from './MarketingOptInCheckbox';
import { GiftCardPayment, type AppliedGiftCard } from './GiftCardPayment';
import { splitGiftCardPayment, STRIPE_MINIMUM_MINOR } from '@/lib/gift-card-balance';
import { GeowidgetPicker, preconnectGeowidget, type SelectedPoint } from './GeowidgetPicker';
import { LockerMapSheet } from './LockerMapSheet';
import { SendcloudPointPicker, type SendcloudPickedPoint } from './SendcloudPointPicker';
import { CartAddOns } from './CartAddOns';
import { FreeShippingProgress } from './FreeShippingProgress';
import { freeShippingThreshold, merchandiseToFreeShipping, type PromoRule } from '@/lib/free-shipping';

/**
 * Cart / checkout screen. InPost is the sole carrier: the buyer picks a
 * Paczkomat (Geowidget), a courier address, or free studio pickup, and the
 * receiver contact is collected here — before payment — so the shipment can be
 * created automatically once the order is paid.
 */

type ShipId = DeliveryMethod;

// A saved choice outside this list (e.g. 'odbior' after pickup was switched off) falls back to paczkomat.
const SHIP_IDS: readonly ShipId[] = CHECKOUT_DELIVERY_METHODS;

// Maps each delivery method to its funnel event so we can see which option
// creates friction vs. advantage (InPost locker vs. courier vs. studio pickup).
const SHIP_EVENT: Record<ShipId, string> = {
  paczkomat: 'parcel_locker_select',
  kurier: 'courier_select',
  odbior: 'pickup_select',
};

interface ShipOptionProps {
  id: ShipId;
  active: boolean;
  onPick: (id: ShipId) => void;
  title: string;
  desc: string;
  price: string;
  /** The only method on offer: shown as a fact, not as a one-option choice. */
  lone?: boolean;
}

function ShipOption({ id, active, onPick, title, desc, price, lone = false }: ShipOptionProps) {
  if (lone) {
    return (
      <div className="ship-opt ship-opt--static" data-testid={`shipping-${id}`}>
        <div style={{ flex: 1 }}>
          <div className="so-t">
            <span>{title}</span>
            <span>{price}</span>
          </div>
          <div className="so-d">{desc}</div>
        </div>
      </div>
    );
  }
  // A native radio inside its label: arrow keys, one tab stop for the group
  // and the right semantics come with it. The circle is drawn by .ship-radio.
  return (
    <label className={`ship-opt${active ? ' sel' : ''}`} data-testid={`shipping-${id}`}>
      <input
        type="radio"
        name="delivery-method"
        value={id}
        className="ship-input"
        checked={active}
        onChange={() => onPick(id)}
      />
      <span className="ship-radio" aria-hidden="true" />
      <div style={{ flex: 1 }}>
        <div className="so-t">
          <span>{title}</span>
          <span>{price}</span>
        </div>
        <div className="so-d">{desc}</div>
      </div>
    </label>
  );
}

/** Empty-state see-* buttons: maps CATEGORY_ORDER slugs to i18n keys. */
const SEE_KEYS: { key: string; href: string; primary?: boolean }[] = [
  { key: 'seeMugs',       href: '/kubki',          primary: true },
  { key: 'seeVases',      href: '/wazony' },
  { key: 'seeMidvases',   href: '/wazony-srednie' },
  { key: 'seeBigvases',   href: '/wazony-duze' },
  { key: 'seeDishes',     href: '/talerzyki' },
  { key: 'seeSmallplates', href: '/talerze-male' },
  { key: 'seeMedplates',  href: '/talerze-srednie' },
  { key: 'seePlates',     href: '/talerze-duze' },
  { key: 'seeLargebowls', href: '/duze-michy' },
  { key: 'seeWavybowls',  href: '/miski-falowane' },
  { key: 'seeOvalplates', href: '/talerze-owalne' },
];

const stripePromise = getStripe();


/** The delivery form's id — the pay button sits outside it (next to the total). */
const DELIVERY_FORM_ID = 'delivery-form';
const NO_ADDON_CANDIDATES: Product[] = [];

// Stable id for one checkout attempt, sent to /api/checkout so a retried POST
// (network retry, second tab sharing the same localStorage cart) re-enters
// its own reservation/PaymentIntent instead of 409-ing itself. Persisted
// alongside the cart (acc_cart_v1) so it survives a page reload of the same
// attempt; reset whenever the cart contents change or a checkout succeeds.
const ATTEMPT_ID_KEY = 'acc_checkout_attempt_v1';
/** The marketing opt-in sent with ATTEMPT_ID_KEY's attempt (frozen per attempt). */
const OPT_IN_KEY = 'acc_checkout_optin_v1';

function readOrCreateAttemptId(): string {
  if (typeof window === 'undefined') return '';
  // This tab's live hold keeps its attempt even if another tab rotated the shared id.
  const held = readHeldAttempt();
  if (held) {
    localStorage.setItem(ATTEMPT_ID_KEY, held.attemptId);
    return held.attemptId;
  }
  const saved = localStorage.getItem(ATTEMPT_ID_KEY);
  // A gift-card attempt keeps its id while its payment step is open; once the
  // page is gone that id is the open order's own, never the next attempt.
  if (saved && saved !== readOpenOrder()?.orderId) return saved;
  const id = crypto.randomUUID();
  localStorage.setItem(ATTEMPT_ID_KEY, id);
  return id;
}

// Last delivery country the buyer chose (plan §6: persisted in localStorage).
const COUNTRY_KEY = 'acc_delivery_country_v1';

function readSavedCountry(destinations: readonly CheckoutDestinationOption[]): DestinationCountry | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = localStorage.getItem(COUNTRY_KEY);
    return destinations.find((d) => d.country === saved)?.country ?? null;
  } catch {
    return null;
  }
}

export function CartView({
  privateSaleToken: propSaleToken,
  destinations,
  defaultCountry,
  addOnCandidates = NO_ADDON_CANDIDATES,
}: {
  privateSaleToken?: string | null;
  /**
   * The countries checkout offers, each with the SAME published shipping
   * table checkout charges from (getShippingRatesForDisplay resolved per
   * destination by the server page — client islands cannot reach the DB).
   * Required, with no code-constant default: a caller that forgot it would
   * silently show a price the CMS has since changed away from. Never empty.
   */
  destinations: CheckoutDestinationOption[];
  /** The country preselected for this visitor (defaultCheckoutCountry). */
  defaultCountry: DestinationCountry;
  /** "Same parcel" add-on candidates (cartAddOnCandidates), server-loaded. */
  addOnCandidates?: Product[];
}) {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  const mounted = useMounted();
  const ids = useCart((s) => s.ids);
  const remove = useCart((s) => s.remove);
  const add = useCart((s) => s.add);
  const replace = useCart((s) => s.replace);
  const { lines: allLines, status: linesStatus } = useCartLines(ids, locale);
  // 'refreshing' still renders the previous lines, but anything that sends
  // or charges the cart waits for the resolved set.
  const linesSettled = linesStatus === 'ready';

  // Private-sale mode: driven solely by the `?sale=<TOKEN>` URL param (passed in from
  // the server component). The cart is a locked bundle of (already-`sold`) pieces:
  // seeded from the link, not pruned against inventory, and not editable.
  const saleToken = propSaleToken ?? null;
  // N-1: scrub the single-use ?sale= token from the URL now that the server has
  // handed it to us as a prop — keeps it out of gtag's ambient page_location,
  // browser history, and the Referer header. Private-sale mode is already seeded
  // from propSaleToken, so a later hard reload intentionally drops to the normal cart.
  useStripUrlParams(['sale']);
  const privateSale = saleToken !== null;
  const [privateSaleError, setPrivateSaleError] = useState(false);
  // True until the bundle fetch settles, so we show a placeholder instead of briefly
  // flashing the normal empty-cart state while the cart is still empty.
  const [privateSaleLoading, setPrivateSaleLoading] = useState<boolean>(propSaleToken != null);

  // Shipping choice — lazy-init from sessionStorage (SSR-safe via typeof window guard)
  const [shipChoice, setShipChoice] = useState<ShipId>(() => {
    if (typeof window !== 'undefined') {
      const saved = sessionStorage.getItem('acc_ship');
      if (saved && (SHIP_IDS as string[]).includes(saved)) return saved as ShipId;
    }
    return 'paczkomat';
  });

  // Receiver contact (all methods) + courier address + selected Paczkomat.
  const [contact, setContact] = useState({ firstName: '', lastName: '', email: '', phone: '' });
  // The delivery and contact exactly as the accepted checkout request sent
  // them — the payment step's recap shows this snapshot, never live state the
  // buyer could still have changed while the request was in flight.
  const [sentRecap, setSentRecap] = useState<{ delivery: string; contact: typeof contact } | null>(null);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [address, setAddress] = useState({ street: '', building: '', city: '', postCode: '' });
  const [locker, setLocker] = useState<SelectedPoint | null>(null);
  // Delivery country, and the Sendcloud point picked for it (Sendcloud lanes).
  const [deliveryCountry, setDeliveryCountry] = useState<DestinationCountry>(
    () => readSavedCountry(destinations) ?? defaultCountry,
  );
  const [servicePoint, setServicePoint] = useState<SendcloudPickedPoint | null>(null);
  // The InPost map is heavy (400px+ on phones) and used to sit between the
  // fields and the pay CTA unconditionally. It now mounts only on explicit
  // intent and collapses back to the chosen point after selection.
  const [lockerMapOpen, setLockerMapOpen] = useState(false);
  // Closing the map from inside it (close button, Escape, a picked point)
  // hands focus back to the button that opened it; a country switch, which
  // also closes it, leaves focus on the country select.
  const lockerToggleRef = useRef<HTMLButtonElement>(null);
  const restoreLockerFocus = useRef(false);
  const closeLockerMap = useCallback(() => {
    restoreLockerFocus.current = true;
    setLockerMapOpen(false);
  }, []);
  useEffect(() => {
    if (lockerMapOpen || !restoreLockerFocus.current) return;
    restoreLockerFocus.current = false;
    lockerToggleRef.current?.focus();
  }, [lockerMapOpen]);
  // The last removed piece, offered back for a few seconds — each is one of a
  // kind, so a slip of the thumb should not cost the buyer the piece.
  const [undoPiece, setUndoPiece] = useState<{ line: Extract<CartLine, { kind: 'ceramic' }>; name: string } | null>(null);
  useEffect(() => {
    if (!undoPiece) return;
    const timer = window.setTimeout(() => setUndoPiece(null), 8000);
    return () => window.clearTimeout(timer);
  }, [undoPiece]);
  // Inline validation: a field shows its error once the buyer left it with
  // something typed (blur), or after any submit attempt — never while they
  // are still on their first pass through an empty form.
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [touched, setTouched] = useState<ReadonlySet<DeliveryField>>(() => new Set());
  const fieldRefs = useRef<Partial<Record<DeliveryField, HTMLElement | null>>>({});
  // Phones: the order summary folds into one bar above the form (it renders
  // below the pay button otherwise), and a fixed pay bar stands in for the
  // in-flow pay button while that button is still below the viewport.
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [ctaBelowView, setCtaBelowView] = useState(false);
  const ctaEl = useRef<HTMLDivElement | null>(null);
  const ctaTracking = useRef<(() => void) | null>(null);
  // Scroll/resize position checks, not an IntersectionObserver: a jump that
  // carries the button straight from below the viewport to above it (end
  // key, anchor, fling) never intersects, so an observer would leave the bar
  // stuck in its old state.
  const trackCta = useCallback((el: HTMLDivElement | null) => {
    ctaTracking.current?.();
    ctaTracking.current = null;
    ctaEl.current = el;
    if (!el) {
      setCtaBelowView(false);
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      // Below the fold only: once the buyer has scrolled past the button
      // (into the footer) the bar would just cover the page.
      setCtaBelowView(el.getBoundingClientRect().top >= window.innerHeight);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    // Layout changes move the button without any scroll event (opening the
    // folded summary above it at scroll offset 0, an error line appearing).
    const layout = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    layout?.observe(document.body);
    update();
    ctaTracking.current = () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      layout?.disconnect();
    };
  }, []);
  // Once the PaymentIntent exists the delivery form makes way for the Stripe
  // step: put its heading on screen and give it focus, so the buyer (and a
  // screen reader) lands on what comes next instead of a vanished form.
  const payHeading = useRef<HTMLHeadingElement | null>(null);

  const viewedCartKeys = useRef(new Set<string>());
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  // The order behind the open PaymentIntent (the attemptId it was sent under —
  // the attemptId itself is reset on success). "Zmień" names it to the server.
  const [sentOrderId, setSentOrderId] = useState<string | null>(null);
  const [editingDelivery, setEditingDelivery] = useState(false);
  // The Payment Element is confirming: "Zmień" waits (see CheckoutForm).
  const [paymentConfirming, setPaymentConfirming] = useState(false);
  // After "Zmień" the pieces' hold sits under the current attemptId, which
  // has not been sent yet. Until it is, a cart or promo change must not swap
  // the id (that would 409 against the buyer's own hold) — an unsent id
  // carries no Stripe idempotency or promo claim to protect.
  const heldUnsentAttempt = useRef<string | null>(null);
  // The checkout after "Zmień" continues the same journey: no second begin_checkout.
  const checkoutResumedAfterEdit = useRef(false);
  // What /api/checkout actually priced the PaymentIntent from (minor units).
  // Everything below re-computes continuously from the code-default rate
  // tables; these do not. Once `clientSecret` exists the summary renders THESE
  // — a CMS rate republish (or a currency flip) mid-payment can no longer
  // leave the buyer reading a number Stripe will not charge.
  const [confirmedAmounts, setConfirmedAmounts] = useState<CheckoutAmounts | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [inventoryReady, setInventoryReady] = useState(false);
  const [availableIds, setAvailableIds] = useState<Set<string> | null>(null);
  const [soldIds, setSoldIds] = useState<Set<string>>(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [attemptId, setAttemptId] = useState<string>(() => readOrCreateAttemptId());
  // This tab's hold across a remount (see open-order.ts). `reclaim`: an unpaid
  // order's hold is being moved to this attempt ('pending'), or that could
  // not be settled yet ('failed' — retried at checkout). While either lasts
  // the pieces may still be the buyer's, so nothing is pruned. `heldIds`: the
  // pieces this attempt holds, kept in the cart unless sold.
  const [reclaim, setReclaim] = useState<'none' | 'pending' | 'failed'>(() =>
    typeof window !== 'undefined' && saleToken === null && readOpenOrder() ? 'pending' : 'none',
  );
  const [heldIds, setHeldIds] = useState<Set<string>>(() =>
    new Set(typeof window !== 'undefined' && saleToken === null && readHeldAttempt()?.attemptId === attemptId ? readHeldAttempt()?.ids : []),
  );
  const reclaimRun = useRef<Promise<boolean> | null>(null);
  function holdPieces(ids: string[]) {
    heldUnsentAttempt.current = attemptId;
    rememberHeldAttempt({ attemptId, ids, until: Date.now() + HOLD_TTL_MS });
    setHeldIds(new Set(ids));
  }
  /**
   * Moves an unpaid order's hold to this attempt (/api/checkout/edit). True
   * once settled: moved, or nothing left to move. False on an ambiguous answer
   * (Stripe or the server unreachable, the order busy): the record stays, so
   * the checkout and the next mount try again under the same attempt.
   */
  function reclaimHold(): Promise<boolean> {
    const openOrder = readOpenOrder();
    if (!openOrder) return Promise.resolve(true);
    // Guard the id first: the cart lines resolving would otherwise swap it
    // before the transfer lands (see heldUnsentAttempt).
    // (`reclaim` is already 'pending' from mount, or 'failed' on a retry:
    // either way nothing is pruned until this settles.)
    heldUnsentAttempt.current = attemptId;
    // Sent before under this attempt: its answer may have been lost after the
    // hold moved, and a resend then reads order_not_pending.
    const sentBefore = openOrder.sentTo === attemptId;
    rememberOpenOrder({ ...openOrder, sentTo: attemptId });
    reclaimRun.current ??= fetch('/api/checkout/edit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: openOrder.orderId, clientSecret: openOrder.clientSecret, nextAttemptId: attemptId }),
    })
      .then(async (r) => {
        const data = (await r.json().catch(() => ({}))) as { error?: string; transferred?: number };
        if (r.ok) {
          forgetOpenOrder();
          if ((data.transferred ?? 0) > 0) {
            checkoutResumedAfterEdit.current = true;
            holdPieces(openOrder.ids);
          } else heldUnsentAttempt.current = null;
          return true;
        }
        if (data.error === 'order_not_pending' && sentBefore) {
          // Most likely our own earlier transfer: keep its pieces (unless sold).
          forgetOpenOrder();
          holdPieces(openOrder.ids);
          return true;
        }
        // Definitive: not this buyer's order, or nothing left to pay on it.
        if (r.status === 400 || r.status === 403 || data.error === 'order_not_pending' || data.error === 'edit_unsupported') {
          forgetOpenOrder();
          heldUnsentAttempt.current = null;
          return true;
        }
        return false;
      })
      .catch(() => false)
      .then((settled) => {
        reclaimRun.current = null;
        setReclaim(settled ? 'none' : 'failed');
        return settled;
      });
    return reclaimRun.current;
  }
  // Opt-in already sent with this attemptId (null = nothing sent yet). While
  // set, the checkbox is locked to it — see readSentMarketingOptIn. Derived
  // per render: this page's own send wins, else the persisted one (read only
  // after mount, so SSR and hydration agree). A new attemptId unlocks it.
  const [sentOptIn, setSentOptIn] = useState<{ attemptId: string; optIn: boolean } | null>(null);
  const lockedOptIn =
    sentOptIn?.attemptId === attemptId
      ? sentOptIn.optIn
      : mounted
        ? readSentMarketingOptIn(OPT_IN_KEY, attemptId)
        : null;

  function resetAttemptId() {
    // A retired id no longer owns the held pieces: the guard goes with it.
    heldUnsentAttempt.current = null;
    const id = crypto.randomUUID();
    localStorage.setItem(ATTEMPT_ID_KEY, id);
    setAttemptId(id);
  }

  // Applied promo: server-validated preview `{ code, discount /* minor units */ }`.
  // Display-only — checkout receives just the code string and re-validates.
  // `rule` (how the code scales with the cart) prices the next piece for the
  // free-delivery prompt; absent, the prompt falls back to the net gap.
  const [promo, setPromo] = useState<{ code: string; discount: number; rule?: PromoRule } | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoBusy, setPromoBusy] = useState(false);
  // A PromoIneligibleReason from the server, or 'network' for transport failures.
  const [promoError, setPromoError] = useState<string | null>(null);
  const [giftCard, setGiftCard] = useState<AppliedGiftCard | null>(null);
  const [balancePayment, setBalancePayment] = useState<{ giftCard: number; cash: number } | null>(null);

  // Persist the buyer's delivery choice.
  useEffect(() => {
    sessionStorage.setItem('acc_ship', shipChoice);
  }, [shipChoice]);

  // Warm the InPost map's origin while the buyer fills the form, so opening
  // the picker does not start with a cold DNS/TLS handshake.
  useEffect(() => {
    if (shipChoice === 'paczkomat') preconnectGeowidget();
  }, [shipChoice]);

  // On mount: private sale → seed the cart from the link's bundle; normal cart → prune sold items.
  useEffect(() => {
    if (saleToken !== null) {
      // privateSaleLoading starts true when entering private mode; flip it off once settled.
      fetch(`/api/private-sale?token=${encodeURIComponent(saleToken)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('invalid'))))
        .then(({ product_ids }: { product_ids: string[] }) => {
          const hasHidden = product_ids.some((id) => {
            const p = registryProductById(id);
            return p !== undefined && isCategoryHidden(p.category);
          });
          if (hasHidden) { setPrivateSaleError(true); return; }
          replace(product_ids);
        })
        .catch(() => setPrivateSaleError(true))
        .finally(() => setPrivateSaleLoading(false));
      return;
    }
    // A hold this attempt already owns (a remount after a reclaim or "Zmień").
    if (heldIds.size > 0) heldUnsentAttempt.current = attemptId;
    void reclaimHold();
    // Fetch availability only — the prune-against-it effect below applies it
    // once the cart-lines DTO has resolved which ids are real ceramic lines
    // in the first place (see that effect's own comment for why).
    fetch('/api/inventory')
      .then((r) => { if (!r.ok) throw new Error('availability_unavailable'); return r.json(); })
      .then(({ available, sold }: { available: string[]; sold?: string[] }) => {
        if (!Array.isArray(available)) throw new Error('availability_unavailable');
        setSoldIds(new Set(Array.isArray(sold) ? sold : []));
        setAvailableIds(new Set(available));
        setInventoryReady(true);
      })
      .catch(() => setInventoryReady(false));
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sold-piece pruning: silent (no buyer-visible notice — "someone else just
  // bought it" needs no explanation the way "this was never purchasable"
  // does). Gated on BOTH the inventory fetch above and the cart-lines DTO
  // being 'ready', and scoped to already-resolved `kind: 'ceramic'` lines —
  // NOT raw ids. A bare id that /api/inventory doesn't list could just as
  // easily be unknown/withdrawn/malformed, not merely sold; pruning by raw
  // id here would silently drop it before the unavailable-line effect below
  // ever saw it in `allLines`, losing the buyer-visible notice that effect
  // exists to show.
  // The buyer's own hold reads as reserved (not available): wait while it is
  // being reclaimed, then keep the pieces it covers unless they are sold —
  // the checkout POST still reports any that are gone.
  useEffect(() => {
    if (!availableIds || linesStatus !== 'ready' || reclaim !== 'none') return;
    allLines.forEach((l) => {
      if (l.kind !== 'ceramic' || availableIds.has(l.id)) return;
      if (heldIds.has(l.id) && !soldIds.has(l.id)) return;
      remove(l.id);
    });
  }, [availableIds, soldIds, heldIds, allLines, linesStatus, remove, reclaim]);

  // Auto-remove any cart id the server-side resolver could not resolve
  // (unknown, withdrawn, malformed token) with a one-time visible notice —
  // replaces the old resolver's silent-drop behavior. Fires whenever the
  // cart-lines DTO resolves/re-resolves, not just on mount, so an id that
  // becomes unavailable later (e.g. withdrawn while sitting in the cart) is
  // still caught. `handledUnavailableIds` guards against reprocessing the
  // same id on a subsequent re-render/re-fetch.
  const handledUnavailableIds = useRef(new Set<string>());
  const [showUnavailableNotice, setShowUnavailableNotice] = useState(false);
  useEffect(() => {
    if (linesStatus !== 'ready') return;
    const newlyUnavailable = allLines.filter(
      (l) => l.kind === 'unavailable' && !handledUnavailableIds.current.has(l.id),
    );
    if (newlyUnavailable.length === 0) return;
    newlyUnavailable.forEach((l) => {
      handledUnavailableIds.current.add(l.id);
      remove(l.id);
    });
    setShowUnavailableNotice(true);
  }, [allLines, linesStatus, remove]);

  // This is the ceramics merchandise cart — gift cards are their own
  // exclusive checkout track (no shipping, no mixing) with a dedicated flow,
  // so any gift-card token that ends up in the shared cart store is dropped
  // here rather than half-rendered through ceramic-shaped UI.
  const lines = allLines.filter((l): l is Extract<CartLine, { kind: 'ceramic' }> => l.kind === 'ceramic');
  const n = lines.length;
  const ship: ShipId = shipChoice;
  const currency = useCurrency();
  // Stripe only charges pln/eur/gbp; toChargeableCurrency maps any other
  // display currency to EUR.
  const chargeCurrency = toChargeableCurrency(currency);
  const { fmt, code: analyticsCurrency } = currencyFormatter(currency);
  const priceOfLine = (l: Extract<CartLine, { kind: 'ceramic' }>) => priceOfCurrency(l.product, currency);
  const destination =
    destinations.find((d) => d.country === deliveryCountry) ??
    destinations.find((d) => d.country === defaultCountry) ??
    destinations[0];
  const subtotal = lines.reduce((s, l) => s + priceOfLine(l), 0);
  // Server preview is in minor units; the cart's own math is in major units.
  const promoDiscount = promo ? promo.discount / 100 : 0;
  // `destination.rates` is the same published table checkout resolves for
  // this country via getShippingRatesForCheckout, and the free-shipping
  // threshold is applied by the same rule (net of the promo discount), so
  // what's shown here always matches what the buyer is charged.
  const shippingOf = (method: ShipId) =>
    cartShippingEstimate({
      currency,
      base: shippingOfCurrency(currency, method, destination.rates),
      subtotal,
      discount: promoDiscount,
    });
  const shipCost = shippingOf(ship);
  // What the free-shipping threshold is measured on (D2: after the promo).
  const freeShipNet = subtotal - promoDiscount;
  const freeShipThreshold = freeShippingThreshold(currency);
  // "Add X more" is an offer only while the cart can still change (not a
  // locked private-sale bundle, not after the PaymentIntent) and the chosen
  // method actually costs something: a published 0 rate is free already.
  const showFreeShip = !privateSale && !clientSecret && shippingOfCurrency(currency, ship, destination.rates) > 0;
  // Merchandise still to add, pricing the next piece through the promo (a
  // percent code discounts it too) so what the prompt asks for and what the
  // strip recommends really qualify at checkout.
  const toAddFor = (extra: number) =>
    merchandiseToFreeShipping({ subtotal: subtotal + extra, discount: promoDiscount, threshold: freeShipThreshold, promo: promo?.rule });
  const freeShipToAdd = toAddFor(0);
  // The add-on strip ranks by what is still missing. A piece just added from
  // the strip has no resolved cart line for a moment (useCartLines
  // 'refreshing'), so count its price at once: otherwise the ranking shifts a
  // second time when the line lands and unmounts the card that just received
  // focus (the same reason CartAddOns counts its family early).
  const resolvedIds = new Set(lines.map((l) => l.id));
  const pendingAddOnValue = addOnCandidates
    .filter((p) => ids.includes(p.id) && !resolvedIds.has(p.id))
    .reduce((sum, p) => sum + priceOfCurrency(p, currency), 0);
  const addOnToAdd = showFreeShip && shipCost > 0 ? toAddFor(pendingAddOnValue) : null;
  const total = subtotal + shipCost - promoDiscount;
  const cardSplit = giftCard?.currency === chargeCurrency && total > 0
    ? splitGiftCardPayment(Math.round(total * 100), giftCard.available, STRIPE_MINIMUM_MINOR[chargeCurrency]) : null;
  // The figures the order summary renders. Before the PaymentIntent exists
  // this is the live estimate above — a legitimate pre-payment quote that must
  // keep tracking the buyer's delivery/promo/currency choices. After it
  // exists, the server's confirmed amounts win outright: the charge is locked,
  // so the display has to be too (same reasoning as the frozen promo row
  // below). A missing/malformed `amounts` payload parses to null and simply
  // leaves the estimate in place — never a blank or garbled price.
  const summary = cartSummaryAmounts(
    { currency, subtotal, shipping: shipCost, discount: promoDiscount, total },
    clientSecret ? confirmedAmounts : null,
  );
  const { fmt: sumFmt } = currencyFormatter(summary.currency);
  // What the pay button charges: the card remainder after a gift card,
  // otherwise the confirmed total (both in the charged currency).
  const payAmount = balancePayment ? balancePayment.cash / 100 : summary.total;
  useEffect(() => {
    if (!clientSecret) return;
    const heading = payHeading.current;
    if (!heading) return;
    // Instant: the Elements mount right after would cancel a smooth scroll.
    heading.scrollIntoView({ block: 'center' });
    heading.focus({ preventScroll: true });
  }, [clientSecret]);

  const recapContact = sentRecap?.contact ?? null;

  /** The chosen delivery as one line for the read-only recap on the payment step. */
  function deliveryRecap(): string {
    if (ship === 'odbior') return t('ship.pickupT');
    const regionNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames([locale], { type: 'region' }) : null;
    const country = destinations.length > 1 ? ` (${regionNames?.of(destination.country) ?? destination.country})` : '';
    if (ship === 'kurier') {
      const street = `${address.street.trim()} ${address.building.trim()}`.trim();
      return `${t('ship.courierT')}: ${street}, ${address.postCode.trim()} ${address.city.trim()}${country}`;
    }
    const point =
      destination.channel === 'sendcloud'
        ? servicePoint &&
          [
            servicePoint.name,
            [`${servicePoint.street} ${servicePoint.houseNumber}`.trim(), `${servicePoint.postalCode} ${servicePoint.city}`.trim()]
              .filter(Boolean)
              .join(', '),
          ]
            .filter(Boolean)
            .join(' — ')
        : locker && [locker.name, locker.address].filter(Boolean).join(' — ');
    return `${t('ship.paczkomatT')}${point ? `: ${point}` : ''}${country}`;
  }
  // GiftCardPayment formats server-confirmed minor amounts — including the
  // cash remainder Stripe will actually take. Once those exist it has to use
  // the CHARGED currency, not the live switcher's: the header switcher stays
  // usable behind the mounted payment form, and relabelling the cash-due
  // figure is the same desync the summary rows above are protected against.
  // Before confirmation there is nothing charged yet, so the live currency is
  // correct (and is what `giftCard.currency` is matched against).
  const giftCardCurrency = summary.confirmed ? summary.currency : chargeCurrency;
  const cartKey = lines.map((l) => l.id).join('|');

  // Add-ons: families already in the cart rank last.
  const cartFamilies = new Set<CategorySlug>(lines.map((l) => l.product.category));
  // After the last add-on card is added, the strip unmounts: focus the new
  // cart line's link once it has resolved, else the cart heading.
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  // The strip's view_item_list goes once per visit, across its remounts.
  const [addOnsImpressionSent, setAddOnsImpressionSent] = useState(false);
  const cartHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (pendingFocusId === null || linesStatus === 'loading' || linesStatus === 'refreshing') return;
    const link = document.querySelector<HTMLElement>(
      `[data-testid="cart-line"][data-product-id="${CSS.escape(pendingFocusId)}"] .thumb`,
    );
    (link ?? cartHeading.current)?.focus();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot hand-off, cleared once applied
    setPendingFocusId(null);
  }, [pendingFocusId, linesStatus]);

  // The cart changing (add/remove) — or the applied promo code changing — means
  // this is a different purchase intent than whatever was persisted: the Stripe
  // idempotency key is amount-sensitive and the redemption claim is
  // promo-bound, so both are part of the attempt identity (hard Phase 3 gate,
  // see attemptIdentityKey). Regenerate so a stale attemptId is never reused.
  // Skips the initial mount (same attempt).
  const attemptKey = attemptIdentityKey(cartKey, promo?.code ?? null) + (giftCard ? `\ncard:${giftCard.code}:${chargeCurrency}:${ship}` : '');
  const attemptCartKey = useRef(attemptKey);
  useEffect(() => {
    if (attemptCartKey.current === attemptKey) return;
    attemptCartKey.current = attemptKey;
    if (heldUnsentAttempt.current !== null && heldUnsentAttempt.current === attemptId) return;
    const id = crypto.randomUUID();
    localStorage.setItem(ATTEMPT_ID_KEY, id);
    setAttemptId(id);
    // attemptId is read, not tracked: only a new identity key regenerates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptKey]);

  // Keep an applied promo honest when its inputs change: the previewed discount
  // was computed for a specific cart + currency, so a line add/remove or a
  // currency switch re-validates it (and an emptied cart just drops it). On a
  // network failure the code is kept — checkout remains the authority.
  const promoSyncKey = `${cartKey}|${chargeCurrency}`;
  const promoSyncRef = useRef(promoSyncKey);
  useEffect(() => {
    if (promoSyncRef.current === promoSyncKey) return;
    promoSyncRef.current = promoSyncKey;
    if (!promo) return;
    // /api/promo/validate resolves ids itself server-side — no need to
    // re-resolve cart lines here, just forward the raw (non-gift-card) ids.
    const current = useCart.getState().ids.filter((id) => !isGiftCardToken(id));
    // An emptied cart renders no promo UI at all; the next cart change lands
    // back here and re-validates, so no synchronous state write is needed.
    if (current.length === 0) return;
    let cancelled = false;
    fetch('/api/promo/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: promo.code, ids: current, locale }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok: boolean; code?: string; discount?: number; rule?: unknown; reason?: string } | null) => {
        if (cancelled || !data) return;
        if (data.ok && typeof data.discount === 'number') {
          setPromo({ code: data.code ?? promo.code, discount: data.discount, rule: parsePromoRule(data.rule) });
        } else if (!data.ok) {
          setPromo(null);
          setPromoError(data.reason ?? 'not_found');
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promoSyncKey]);

  async function applyPromo() {
    const raw = promoInput.trim();
    // The ids sent are the resolved lines: wait until a just-added piece has one.
    if (!raw || promoBusy || !linesSettled) return;
    setPromoBusy(true);
    setPromoError(null);
    // Every apply-attempt outcome fires promo_apply — attempts are legitimately
    // repeatable, so unlike checkout_error this needs no dedup. `result` is the
    // GA4-facing outcome; `code` is the raw (unnormalized) input the buyer typed.
    const track = 'ceramics';
    const fireApplyEvent = (result: string) =>
      pushDataLayer(buildEngagementEvent('promo_apply', { result, code: raw, track }));
    try {
      const res = await fetch('/api/promo/validate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: raw, ids: lines.map((l) => l.id), locale }),
      });
      if (!res.ok) {
        // 400 (malformed) is indistinguishable from an unknown code for the
        // buyer; 429/5xx are retryable transport problems.
        if (res.status === 400) {
          setPromoError('not_found');
          fireApplyEvent('not_found');
        } else {
          setPromoError('network');
          fireApplyEvent('network_error');
        }
        return;
      }
      const data = (await res.json()) as
        | { ok: true; code: string; discount: number; rule?: unknown }
        | { ok: false; reason: string };
      if (data.ok) {
        setPromo({ code: data.code, discount: data.discount, rule: parsePromoRule(data.rule) });
        setPromoInput('');
        fireApplyEvent('valid');
      } else {
        setPromoError(data.reason);
        fireApplyEvent(data.reason);
      }
    } catch {
      setPromoError('network');
      fireApplyEvent('network_error');
    } finally {
      setPromoBusy(false);
    }
  }

  function removePromo() {
    setPromo(null);
    setPromoError(null);
  }

  function undoRemove() {
    if (!undoPiece) return;
    const { line } = undoPiece;
    add(line.id);
    pushDataLayer(buildAddToCartEvent(line.product, { currency: analyticsCurrency, itemPrices: [priceOfLine(line)] }));
    setUndoPiece(null);
  }

  function undoToast() {
    if (!undoPiece) return null;
    return (
      <p className="cart-undo" role="status" data-testid="cart-undo">
        <span>{t('cart.removed', { name: undoPiece.name })}</span>
        <button type="button" onClick={undoRemove} data-testid="cart-undo-button">
          {t('cart.undo')}
        </button>
      </p>
    );
  }

  /** Maps a validate/checkout promo failure reason to its cart.promo.* copy. */
  const promoErrorKey = (reason: string) => {
    const key =
      reason === 'expired' ? 'expired'
      : reason === 'not_started' ? 'notStarted'
      : reason === 'wrong_track' ? 'wrongTrackCeramics'
      : reason === 'exhausted' ? 'exhausted'
      : reason === 'network' ? 'networkError'
      : 'invalid'; // not_found, inactive, anything unrecognised
    return `cart.promo.${key}` as Parameters<typeof t>[0];
  };

  useEffect(() => {
    if (lines.length === 0 || viewedCartKeys.current.has(cartKey)) return;
    viewedCartKeys.current.add(cartKey);
    const items = analyticsItemsForIds(
      lines.map((l) => l.id),
      lines.map(priceOfLine),
    );
    pushDataLayer(buildViewCartEventFromItems(items, { currency: analyticsCurrency }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, lines]);

  function handlePickShip(id: ShipId) {
    // Locked while a checkout POST is in flight: it carries the current method.
    if (submitting) return;
    // Fire only on an actual change — re-clicking the active option must not
    // double-count the selection.
    if (id === ship) return;
    pushDataLayer(buildEngagementEvent(SHIP_EVENT[id], { method: id, page: 'cart' }));
    setShipChoice(id);
  }

  function handlePickCountry(country: DestinationCountry) {
    // Locked while a checkout POST is in flight: its answer is for the
    // country it was sent with.
    if (submitting || country === destination.country) return;
    setDeliveryCountry(country);
    // A point belongs to one country (and the price to its zone): pick again.
    setLocker(null);
    setServicePoint(null);
    setLockerMapOpen(false);
    try {
      localStorage.setItem(COUNTRY_KEY, country);
    } catch {
      // Private mode / blocked storage: the choice just is not remembered.
    }
    // The same choice for the server: the PDP estimate and this page's
    // preselection read it (defaultCheckoutCountry).
    const secure = window.location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${DELIVERY_COUNTRY_COOKIE}=${country}; path=/; max-age=31536000; samesite=lax${secure}`;
  }

  // Client-side gate: the shipment needs the right fields per method. The
  // errors drive the inline messages; the server re-validates regardless.
  const pointChosen =
    destination.channel === 'sendcloud'
      ? servicePoint !== null && servicePoint.country === destination.country
      : locker !== null;
  const fieldErrors = validateDeliveryForm({ method: ship, contact, address, pointChosen });
  const invalidFields = invalidDeliveryFields(fieldErrors);
  const deliveryReady = invalidFields.length === 0;

  /** The error to show for a field right now (see submitAttempted/touched). */
  const shownError = (field: DeliveryField) =>
    submitAttempted || touched.has(field) ? fieldErrors[field] : undefined;

  // Offered once the buyer left the field (or tried to pay), never mid-typing.
  const emailSuggestion =
    submitAttempted || touched.has('email') ? suggestEmailDomain(contact.email) : null;

  function markTouched(field: DeliveryField, value: string) {
    // Leaving an empty field on the way down is not a mistake yet.
    if (value.trim() === '') return;
    reportFieldError(field);
    if (touched.has(field)) return;
    setTouched((prev) => new Set(prev).add(field));
  }

  // Field-level funnel events (form.md § Measurement): where the form loses
  // buyers. Field names and error codes only — never what was typed (PII).
  const formStartReported = useRef(false);
  const reportedFieldErrors = useRef(new Set<string>());

  /** Once per page view, on the first focus anywhere in the delivery form. */
  function reportFormStart() {
    if (formStartReported.current) return;
    formStartReported.current = true;
    pushDataLayer(buildEngagementEvent('checkout_form_start', { page: 'cart' }));
  }

  /** A field left with an invalid value — once per field and error code. */
  function reportFieldError(field: DeliveryField) {
    const error = fieldErrors[field];
    if (!error) return;
    const key = `${field}:${error}`;
    if (reportedFieldErrors.current.has(key)) return;
    reportedFieldErrors.current.add(key);
    pushDataLayer(buildEngagementEvent('checkout_field_error', { fields: field, reason: error }));
  }

  /** Error/aria wiring shared by every validated input. */
  function fieldA11y(field: DeliveryField) {
    const error = shownError(field);
    return {
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error ? `delivery-error-${field}` : undefined,
    } as const;
  }

  function fieldError(field: DeliveryField) {
    const error = shownError(field);
    if (!error) return null;
    return (
      <span className="field-error" id={`delivery-error-${field}`} data-testid={`field-error-${field}`}>
        {t(`delivery.errors.${error}`)}
      </span>
    );
  }

  function focusField(field: DeliveryField) {
    const el = fieldRefs.current[field];
    if (!el) return;
    // The point "field" is its wrapper: focus the picker's button inside it.
    const target = field === 'point' ? (el.querySelector('button') ?? el) : el;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Centre it rather than letting focus() scroll it under the sticky header.
    el.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
    target.focus({ preventScroll: true });
  }

  /**
   * Enter in a text field moves on to the next one (the validated inputs are
   * the named ones) instead of submitting a half-filled form; Enter in the
   * last field submits it.
   */
  function handleFieldEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    const form = e.currentTarget.form;
    if (!form) return;
    const fields = [...form.querySelectorAll<HTMLInputElement>('input[name]:not([type="checkbox"])')];
    const next = fields[fields.indexOf(e.currentTarget) + 1];
    if (!next) return;
    e.preventDefault();
    next.focus();
  }

  // Back on the form after "Zmień": bring its first field into view and focus.
  const editedDelivery = useRef(false);
  useEffect(() => {
    if (clientSecret || !editedDelivery.current) return;
    editedDelivery.current = false;
    focusField('firstName');
  }, [clientSecret]);

  /**
   * "Zmień" on the payment step: the server retires the open PaymentIntent and
   * moves the pieces' hold to the current (unsent) attemptId, then the delivery
   * form comes back with everything as it was. See /api/checkout/edit.
   */
  async function handleEditDelivery() {
    if (!clientSecret || !sentOrderId || editingDelivery || paymentConfirming) return;
    setEditingDelivery(true);
    setCheckoutError(null);
    const backToForm = () => {
      setConfirmedAmounts(null);
      setSentRecap(null);
      setSentOrderId(null);
      setClientSecret(null);
      editedDelivery.current = true;
    };
    try {
      const res = await fetch('/api/checkout/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: sentOrderId, clientSecret, nextAttemptId: attemptId }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { transferred?: number };
        forgetOpenOrder();
        // Only a live transfer is a hold (none moved: it had lapsed).
        if ((data.transferred ?? 0) > 0) holdPieces(lines.map((l) => l.id));
        else heldUnsentAttempt.current = attemptId;
        checkoutResumedAfterEdit.current = true;
        pushDataLayer(buildEngagementEvent('checkout_edit_delivery', { page: 'cart' }));
        backToForm();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (data.error === 'order_not_pending') {
        // Nothing left to pay on that order (e.g. it lapsed): start over from
        // the form — the next checkout reserves the pieces afresh.
        checkoutResumedAfterEdit.current = true;
        backToForm();
        return;
      }
      setCheckoutError(t(data.error === 'payment_in_progress' ? 'cart.paymentInProgress' : 'cart.editFailed'));
    } catch {
      setCheckoutError(t('cart.editFailed'));
    } finally {
      setEditingDelivery(false);
    }
  }

  function handleDeliverySubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Enter inside the open InPost map (its search box) is not a pay intent.
    if (lockerMapOpen && document.activeElement?.closest('.geowidget')) return;
    if (submitting) return;
    if (invalidFields.length > 0) {
      setSubmitAttempted(true);
      // Field names only — never their values (PII).
      pushDataLayer(buildEngagementEvent('checkout_validation_error', { fields: invalidFields.join(',') }));
      focusField(invalidFields[0]);
      return;
    }
    // Sent from the fixed pay bar, the outcome (an error, or the Stripe step
    // replacing the button) lands in the in-flow pay area, below the fold:
    // bring that on screen and move focus to it, as the bar hides itself.
    // Instant, not smooth — the re-render that follows (submitting) cancels a
    // smooth scroll — and the region, not the button, which is disabled while
    // the request runs and would drop focus.
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    if (submitter?.closest('.cart-paybar') && ctaEl.current) {
      ctaEl.current.scrollIntoView({ block: 'center' });
      ctaEl.current.focus({ preventScroll: true });
    }
    void handleCheckout();
  }

  function deliveryBody() {
    return {
      locale,
      delivery_method: ship,
      contact: {
        first_name: contact.firstName.trim(),
        last_name: contact.lastName.trim(),
        email: contact.email.trim(),
        phone: contact.phone.trim(),
      },
      ...(ship !== 'odbior' ? { delivery_country: destination.country } : {}),
      ...(ship === 'paczkomat' && destination.channel === 'inpost_shipx' && locker ? { target_point: locker.name } : {}),
      ...(ship === 'paczkomat' && destination.channel === 'sendcloud' && servicePoint
        ? { service_point_id: String(servicePoint.id) }
        : {}),
      ...(ship === 'kurier'
        ? {
            address: {
              street: address.street.trim(),
              building_number: address.building.trim(),
              city: address.city.trim(),
              post_code: address.postCode.trim(),
              // InPost kurier is domestic only.
              country_code: 'PL',
            },
          }
        : {}),
    };
  }

  async function handleCheckout() {
    if (giftCard && giftCard.currency !== chargeCurrency) {
      setCheckoutError(t('giftBalance.wrongCurrency', { currency: giftCard.currency.toUpperCase() }));
      return;
    }
    if (!privateSale && lines.some((line) => line.kind === 'ceramic') && !inventoryReady) {
      setCheckoutError(t('ceramics.availabilityError'));
      return;
    }
    // Guard against a double-click: a second in-flight /api/checkout would
    // 409 against this buyer's own fresh reservation and silently strip the
    // items from their cart.
    // `linesSettled`: the POST sends the resolved lines, so a piece added a
    // moment ago (still resolving) must not be left out of the order.
    if (lines.length === 0 || submitting || !deliveryReady || !linesSettled) return;
    setSubmitting(true);
    setCheckoutError(null);
    // A redirect payment's hold must be this attempt's before it is sent, or
    // the POST 409s against the buyer's own pieces and drops them.
    if (!privateSale && reclaim !== 'none' && !(await reclaimHold())) {
      setCheckoutError(t('cart.editFailed'));
      setSubmitting(false);
      return;
    }
    forgetRememberedCheckout();
    // Freeze the opt-in for this attemptId BEFORE any await (a retry replays
    // the stored order). Storage is read at send time, not from the last
    // render, so a second tab on the same attemptId sends the first tab's value.
    const optIn = readSentMarketingOptIn(OPT_IN_KEY, attemptId) ?? lockedOptIn ?? marketingOptIn;
    rememberSentMarketingOptIn(OPT_IN_KEY, attemptId, optIn);
    setSentOptIn({ attemptId, optIn });
    setMarketingOptIn(optIn);
    const emailNorm = contact.email.trim().toLowerCase();
    const em = emailNorm ? await sha256Hex(emailNorm) : undefined;
    // begin_checkout itemises the whole cart with server-equal prices.
    const checkoutItems = analyticsItemsForIds(
      lines.map((l) => l.id),
      lines.map(priceOfLine),
    );
    if (!checkoutResumedAfterEdit.current) pushCheckoutStartedItemsOnce(attemptId, checkoutItems, {
      shippingCost: shipCost,
      shippingMethod: ship,
      userData: em ? { em } : undefined,
      currency: analyticsCurrency,
      // Preview figure — the server hasn't confirmed the discount yet at this point.
      coupon: promo?.code,
      discountMinor: promo?.discount,
    });
    // Tracks whether the server actually answered. On any received failure the
    // attemptId must be abandoned (Stripe caches the FIRST response — even an
    // error — per idempotency key for ~24h, so retrying the same key would just
    // replay the failure). But when NO response arrived, the POST may have gone
    // through server-side, and keeping the attemptId is what lets the next
    // click replay onto its own reservation instead of 409-ing it.
    let gotResponse = false;
    let resOk = false;
    let resStatus = 0;
    const recapSent = {
      delivery: deliveryRecap(),
      contact: {
        firstName: contact.firstName.trim(),
        lastName: contact.lastName.trim(),
        email: contact.email.trim(),
        phone: contact.phone.trim(),
      },
    };
    try {
      // The guard after "Zmień" stays up until this POST lands definitively
      // (success below, or a resetAttemptId): a network error, 429/503,
      // checkout_in_progress or invalid_delivery_point keeps the attemptId,
      // and a cart change meanwhile must not swap it — the next POST would
      // 409 against the buyer's own hold and strip those pieces from the cart.
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // Send every line id; the server (validateCart) resolves and prices them.
        body: JSON.stringify({ ids: lines.map((l) => l.id), attemptId, ...deliveryBody(), marketing_cookies: collectMarketingCookies(), ...(optIn ? { marketing_email_opt_in: true } : {}), ...(privateSale && saleToken ? { private_sale_token: saleToken } : {}), ...(promo ? { promo_code: promo.code } : {}), ...(giftCard ? { gift_card_code: giftCard.code } : {}) }),
      });
      gotResponse = true;
      resOk = res.ok;
      resStatus = res.status;
      if (res.status === 409) {
        const conflict = (await res.json()) as { error?: string; sold?: string[] };
        if (conflict.error?.startsWith('gift_card_') || conflict.error === 'order_attempt_conflict' || conflict.error === 'ceramic_unavailable') {
          setCheckoutError(t(conflict.error === 'ceramic_unavailable' ? 'ceramics.cartBlocked' : 'giftBalance.invalid'));
          return;
        }
        if (conflict.error === 'order_conflict') {
          // The attemptId was already consumed by a non-pending order (paid,
          // expired, ...). Start a fresh attempt for the next click and keep
          // the cart intact — nothing here is sold out.
          resetAttemptId();
          pushDataLayer(buildEngagementEvent('checkout_error', { reason: 'order_conflict', status: 409 }));
          setCheckoutError(t('cart.checkoutError'));
          return;
        }
        if (conflict.error === 'checkout_in_progress') {
          // Another POST with this same attemptId is mid-flight (double-click,
          // second tab) or its outcome couldn't be read. KEEP the attemptId —
          // a retry click replays onto the winning checkout instead of starting
          // a fresh attempt that would 409 against its own live hold.
          pushDataLayer(buildEngagementEvent('checkout_error', { reason: 'checkout_in_progress', status: 409 }));
          setCheckoutError(t('cart.checkoutError'));
          return;
        }
        if (conflict.error === 'promo_exhausted') {
          // The code's capacity ran out (or the claim raced away) — drop the
          // code, keep the rest of the form. Removing it changes the attempt
          // identity, so the next click starts a fresh attemptId (the server
          // marked this attempt's order failed during rollback).
          removePromo();
          pushDataLayer(buildEngagementEvent('checkout_error', { reason: 'promo_exhausted', status: 409 }));
          setCheckoutError(t('cart.promo.exhausted'));
          return;
        }
        const sold = conflict.sold ?? [];
        sold.forEach((id) => remove(id));
        pushDataLayer(buildEngagementEvent('checkout_error', { reason: 'sold_out', status: 409, sold_count: sold.length }));
        setCheckoutError(t('cart.soldOut'));
        return;
      }
      if (res.status === 429 || res.status === 503) {
        let body: { error?: string } | undefined;
        if (res.status === 503) {
          try {
            body = (await res.json()) as { error?: string };
          } catch {
            // Bare 503 from checkout is unambiguous.
          }
        }
        const preBody = checkoutPreBodyError(res.status, body);
        if (preBody) {
          pushDataLayer(buildEngagementEvent('checkout_error', {
            reason: preBody.analyticsReason,
            status: preBody.analyticsStatus,
          }));
          setCheckoutError(t(preBody.errorKey));
          return;
        }
      }
      if (!res.ok) {
        let body400: { error?: string; reason?: string } | null = null;
        if (res.status === 400) {
          try {
            body400 = (await res.json()) as { error?: string; reason?: string };
          } catch {
            // Unparseable body — keep generic copy.
          }
        }
        if (body400?.error === 'invalid_delivery_point') {
          // Sendcloud did not confirm the point (gone, unavailable, other
          // country) — refused before anything was reserved or sent to
          // Stripe, gift card or not. Drop it so the buyer picks again, and
          // KEEP the attemptId: if an earlier POST of this attempt succeeded
          // with a lost response, its pending order still holds the pieces,
          // and only the same attemptId replays onto that hold (taking the
          // new point) instead of 409-ing against it until the TTL runs out.
          setServicePoint(null);
          pushDataLayer(buildEngagementEvent('checkout_error', { reason: 'invalid_delivery_point', status: 400 }));
          setCheckoutError(t('cart.checkoutError'));
          return;
        }
        if (body400?.error === 'too_many') {
          // Over the per-order piece cap: refused by validateCart before any
          // reservation or Stripe work, so there is nothing to release — tell
          // the buyer to trim the cart (gift card or not).
          pushDataLayer(buildEngagementEvent('checkout_error', { reason: 'too_many', status: 400 }));
          setCheckoutError(t('cart.tooManyPieces', { max: MAX_CERAMIC_PIECES_PER_ORDER }));
          return;
        }
        if (giftCard) { setCheckoutError(t('giftBalance.unavailable')); return; }
        // Abandon the attemptId: Stripe may have cached this failure under its
        // idempotency key, and the server already released any hold it took —
        // a fresh attempt is the only path that can succeed.
        resetAttemptId();
        let reason = 'checkout_failed';
        let errorMessage = t('cart.checkoutError');
        if (body400?.error === 'invalid_promo') {
          // The code stopped validating between apply and pay (operator
          // deactivation, expiry). Fail closed server-side surfaces here:
          // drop the code, keep the form.
          removePromo();
          reason = 'invalid_promo';
          errorMessage = t(promoErrorKey(body400.reason ?? 'not_found'));
        }
        pushDataLayer(buildEngagementEvent('checkout_error', { reason, status: res.status }));
        setCheckoutError(errorMessage);
        return;
      }
      const response = (await res.json()) as { status?: string; confirmation_url?: string; client_secret?: string; discount?: number; gift_card_amount?: number; cash_amount?: number; amounts?: unknown };
      if (response.status === 'paid' && response.confirmation_url) {
        const confirmation = new URL(response.confirmation_url, window.location.origin);
        if (confirmation.origin !== window.location.origin) throw new Error('Invalid confirmation URL');
        lines.forEach(line => remove(line.id));
        resetAttemptId();
        window.location.assign(confirmation.href);
        return;
      }
      const { client_secret, discount } = response;
      if (!client_secret) throw new Error('Missing payment response');
      // Reject a present-but-unparseable `amounts` the same way a missing
      // client_secret is rejected above — before anything below mounts the
      // payment form on pricing data that can't be trusted. An entirely
      // absent `amounts` (older deployment) is not an error; see
      // resolveConfirmedAmounts.
      const resolvedAmounts = resolveConfirmedAmounts(response.amounts);
      if (!resolvedAmounts.ok) throw new Error('Malformed payment amounts');
      if (typeof response.gift_card_amount === 'number' && typeof response.cash_amount === 'number') {
        setBalancePayment({ giftCard: response.gift_card_amount, cash: response.cash_amount });
      }
      // Re-sync the preview with the authoritative figure (shipping-aware
      // Stripe-minimum clamp can grant slightly more than the preview showed).
      if (promo && typeof discount === 'number') {
        setPromo({ ...promo, discount });
      }
      // Snapshot EVERY line id (+ price) so /koszyk/return fires a complete purchase
      // event (and never false-alarms a "purchase gap").
      rememberCheckoutForReturn(lines.map((l) => l.id), {
        // Deliberately the client-side estimate, not the server's confirmed
        // shipping: GA4 needs PER-ITEM prices, which only exist client-side,
        // so an event mixing server shipping with client item prices would not
        // reconcile. The snapshot stays internally consistent; the display
        // (which has no such constraint) uses the confirmed figures.
        shippingCost: shipCost,
        shippingMethod: ship,
        currency: analyticsCurrency,
        itemPrices: lines.map(priceOfLine),
        userData: em ? { em } : undefined,
        // Server-confirmed figure (just parsed above) — falls back to the
        // preview when the response carried no promo (no code applied).
        coupon: promo?.code,
        discountMinor: typeof discount === 'number' ? discount : promo?.discount,
      });
      // Sent and accepted: the usual identity rules apply again.
      heldUnsentAttempt.current = null;
      // Cash and gift-card alike: a reload or an unpaid redirect reclaims it.
      if (!privateSale) rememberOpenOrder({ orderId: attemptId, clientSecret: client_secret, ids: lines.map((l) => l.id) });
      forgetHeldAttempt();
      // A later, separate purchase must never reuse this attemptId. A gift-card
      // attempt keeps it while this page lives: a retry then replays the same
      // balance order instead of holding the card a second time.
      if (!giftCard) {
        setSentOrderId(attemptId);
        resetAttemptId();
      }
      checkoutResumedAfterEdit.current = false;
      // Kept adjacent to (and ahead of) setClientSecret: `clientSecret` is what
      // switches the summary over to these figures, and the two must land in
      // the same render. React batches both here; the ordering keeps that true
      // if this ever moves out of an event handler.
      setConfirmedAmounts(resolvedAmounts.amounts);
      setSentRecap(recapSent);
      setClientSecret(client_secret);
    } catch {
      // An ERROR response we failed to process is a received failure → fresh
      // attempt (Stripe may have cached that failure under the key). But a 200
      // whose body failed to process means the checkout SUCCEEDED server-side:
      // keep the attemptId so the next click replays the same client_secret.
      // A 409 whose body we couldn't read is also kept: it may have been
      // checkout_in_progress/unavailable (keep-required), and a kept id
      // converges on retry while a wrong reset wipes the cart against the
      // buyer's own live hold. A pure network error also keeps it — see above.
      if (!giftCard && gotResponse && !resOk && !shouldKeepAttemptIdOnCatch(resStatus)) resetAttemptId();
      // Received-but-unprocessable responses are not network errors — report
      // the real status so analytics can tell a parse failure from an outage.
      pushDataLayer(buildEngagementEvent(
        'checkout_error',
        gotResponse
          ? { reason: 'response_parse_error', status: resStatus }
          : { reason: 'network_error', status: 0 },
      ));
      setCheckoutError(t('cart.checkoutError'));
    } finally {
      setSubmitting(false);
    }
  }

  // Stripe redirects back to the locale-prefixed return page so the buyer's
  // language survives the round-trip. PL is the default locale (no prefix).
  const returnUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${locale === 'pl' ? '' : `/${locale}`}/koszyk/return`
      : '/koszyk/return';

  // ── Awaiting hydration ─────────────────────────────────────────────────────
  // Server HTML has no localStorage cart, so rendering the real empty/filled
  // state before hydration flashes "cart is empty" at every visitor with items
  // (and trips a React hydration mismatch). Hold a neutral placeholder until
  // the persisted store is live on the client.
  if (!mounted) {
    return <div className="cart-empty" aria-busy="true" />;
  }

  // ── Seeding a private-sale bundle ──────────────────────────────────────────
  if (privateSale && privateSaleLoading) {
    return <div className="cart-empty" aria-busy="true" />;
  }

  // ── Invalid / expired private-sale link ───────────────────────────────────
  if (privateSale && privateSaleError) {
    return (
      <div className="cart-empty">
        <h2>{t('cart.privateSaleInvalid')}</h2>
      </div>
    );
  }

  // ── Cart-lines DTO still resolving ─────────────────────────────────────────
  // Only reachable when `ids` is non-empty (useCartLines resolves synchronously
  // to 'ready' for an empty cart), so this never masks a genuinely empty cart.
  if (linesStatus === 'loading') {
    return <div className="cart-empty" aria-busy="true" />;
  }

  // ── Cart-lines DTO fetch failed ──────────────────────────────────────────
  // Distinct from the empty state so a transient network failure never reads
  // to the buyer as "your cart was cleared".
  if (linesStatus === 'error') {
    return (
      <div className="cart-empty">
        <h2>{t('cart.loadError')}</h2>
      </div>
    );
  }

  // ── Empty state ──────────────────────────────────────────────────────────
  if (n === 0) {
    return (
      <div className="cart-empty">
        {showUnavailableNotice && <p className="cart-notice">{t('cart.unavailableRemoved')}</p>}
        {undoToast()}
        <h2>{t.rich('cart.emptyH', richTags)}</h2>
        <p>{t('cart.emptyP')}</p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          {SEE_KEYS.filter(({ href }) => !isCategoryHidden(href.slice(1) as CategorySlug)).map(({ key, href, primary }) => (
            <Link
              key={key}
              href={href}
              className={primary ? 'btn btn-primary' : 'btn btn-ghost'}
            >
              {t(`cart.${key}` as Parameters<typeof t>[0])}
              {primary && <> <Icon name="arrow" /></>}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  // Country names in the page language; the select lists them alphabetically.
  const regionNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames([locale], { type: 'region' }) : null;
  const regionName = (code: string) => regionNames?.of(code) ?? code;
  const destinationsByName = [...destinations].sort((a, b) =>
    regionName(a.country).localeCompare(regionName(b.country), locale),
  );

  const priceLabel = (id: ShipId) => {
    const price = shippingOf(id);
    if (price === 0) return t('cart.free');
    return id === 'paczkomat' ? t('ship.paczkomatPrice', { price: fmt(price) }) : fmt(price);
  };

  // Stripe Elements UI in the buyer's language. de is a valid Stripe locale.
  const stripeLocale = (['pl', 'en', 'es', 'de'] as string[]).includes(locale)
    ? (locale as 'pl' | 'en' | 'es' | 'de')
    : 'auto';

  // ── Filled cart ──────────────────────────────────────────────────────────
  return (
    <div className="cart-wrap">

      {/* ── LEFT: task flow (heading, items, form, CTA) ────────────────── */}
      <div className="cart-main">
        <div className="cart-head">
          <div className="eyebrow">{t('cart.eyebrow')}</div>
          <h1 ref={cartHeading} tabIndex={-1}>
            {t('cart.label')} <em>—</em> {n} {t('cart.word', { count: n })}
          </h1>
        </div>
        {showUnavailableNotice && <p className="cart-notice">{t('cart.unavailableRemoved')}</p>}
        {undoToast()}
        <div className="cart-list">
          {lines.map((l) => {
            const p = l.product;
            const cat = CATEGORIES[p.category];
            const name = t(`product.${cat.singularKey}` as Parameters<typeof t>[0]);
            const lineDisplayName = productDisplayName(p, name);
            return (
              <div key={l.id} className="cart-row" data-testid="cart-line" data-product-id={p.id}>
                <Link href={`/${p.category}/${p.id}`} className="thumb" aria-label={lineDisplayName}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.image} srcSet={srcSet(p.image)} sizes="(min-width:561px) 96px, 72px" alt="" />
                </Link>
                <div>
                  <h4>{lineDisplayName}</h4>
                  <div className="meta">{name} {t('cart.oneoff')}</div>
                </div>
                <div className="right">
                  <span className="price">{fmt(priceOfLine(l))}</span>
                  <button
                    className="rm"
                    onClick={() => {
                      remove(p.id);
                      setUndoPiece({ line: l, name: lineDisplayName });
                      pushDataLayer(
                        buildRemoveFromCartEvent(p, {
                          currency: analyticsCurrency,
                          itemPrices: [priceOfLine(l)],
                        }),
                      );
                    }}
                  >
                    <Icon name="trash" /> {t('cart.remove')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {!privateSale && !clientSecret && !submitting && !editingDelivery && (
          // "Same parcel" add-ons. Hidden whenever the cart must not change:
          // a locked private-sale bundle, a created PaymentIntent (amount
          // locked), a POST in flight, or the delivery edit step. CartAddOns
          // itself also refuses gift-card carts and the per-order cap.
          <CartAddOns
            candidates={addOnCandidates}
            cartIds={ids}
            cartFamilies={cartFamilies}
            availableIds={availableIds}
            remaining={addOnToAdd !== null && addOnToAdd > 0 ? addOnToAdd : undefined}
            impressionSent={addOnsImpressionSent}
            onImpression={() => setAddOnsImpressionSent(true)}
            onAddedLast={setPendingFocusId}
          />
        )}

        {!clientSecret && (
          // One form for the delivery choice + details: Enter (the phone
          // keyboard's Go) submits it, and the pay button — outside, next to
          // the total — is its submit button via form=. The Stripe form that
          // replaces the button later is never nested inside it.
          // data-clarity-mask: the form echoes personal data as text, not only in
          // inputs (the email-domain hint, the chosen point's address), and
          // Clarity masks only input values by default.
          <form id={DELIVERY_FORM_ID} noValidate onSubmit={handleDeliverySubmit} onFocusCapture={reportFormStart} data-clarity-mask="true">
          <div className="cart-section">
            <div className="cart-section-label">{t('cart.delivery')}</div>
            {destinations.length > 1 && (
              <label className="field cart-country">
                <span>{t('delivery.country')}</span>
                <select
                  value={destination.country}
                  onChange={(e) => handlePickCountry(e.target.value as DestinationCountry)}
                  autoComplete="country"
                  data-testid="delivery-country"
                  disabled={submitting}
                >
                  {destinationsByName.map((d) => (
                    <option key={d.country} value={d.country}>
                      {regionName(d.country)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {/* InPost España has no points on the Canaries (or in Ceuta): say
                so before the visitor goes looking for one in the picker. */}
            {destination.country === 'ES' && (
              <p className="cart-country-note" data-testid="es-coverage-note">{t('delivery.esNote')}</p>
            )}
            {/* One method on offer (today: lockers only) is a fact, not a
                choice — no radio group around a single radio. */}
            {showFreeShip && <FreeShippingProgress net={freeShipNet} toAdd={freeShipToAdd} currency={currency} placement="form" />}
            <div
              className="ship-opts"
              {...(SHIP_IDS.length > 1 ? { role: 'radiogroup', 'aria-label': t('cart.delivery') } : {})}
            >
              <ShipOption
                id="paczkomat"
                active={ship === 'paczkomat'}
                onPick={handlePickShip}
                title={t('ship.paczkomatT')}
                desc={t('ship.paczkomatD', { days: destination.transitDays })}
                price={priceLabel('paczkomat')}
                lone={SHIP_IDS.length === 1}
              />
              {COURIER_ENABLED && (
                <ShipOption
                  id="kurier"
                  active={ship === 'kurier'}
                  onPick={handlePickShip}
                  title={t('ship.courierT')}
                  desc={t('ship.courierD')}
                  price={priceLabel('kurier')}
                />
              )}
              {STUDIO_PICKUP_ENABLED && (
                <ShipOption
                  id="odbior"
                  active={ship === 'odbior'}
                  onPick={handlePickShip}
                  title={t('ship.pickupT')}
                  desc={t('ship.pickupD')}
                  price={priceLabel('odbior')}
                />
              )}
            </div>
            {/* The fee is per parcel, not per piece. The summary says so too,
                but below the two-column breakpoint it is folded away, so there
                the note sits with the price the buyer is looking at and the
                summary's copy steps aside (`sum-note--in-form`) — one visible
                copy per breakpoint, summary open or not. */}
            {shipCost > 0 && (
              <p className="ship-note" data-testid="delivery-per-parcel">{t('cart.perParcel')}</p>
            )}
          </div>

          <div className="cart-section">
            <div className="cart-section-label">{t('cart.deliveryDetails')}</div>
            <div className="delivery-fields">
              {/* Only while Poland is the one destination checkout offers. */}
              {destinations.length === 1 && destination.country === 'PL' && (
                <p className="cart-pl-only" data-testid="pl-only-note">{t('delivery.plOnly')}</p>
              )}
              <div className="field-row">
                <label className="field">
                  <span>{t('delivery.firstName')}</span>
                  <input
                    ref={(el) => { fieldRefs.current.firstName = el; }}
                    name="firstName"
                    value={contact.firstName}
                    onChange={(e) => setContact((c) => ({ ...c, firstName: e.target.value }))}
                    onBlur={(e) => markTouched('firstName', e.target.value)}
                    onKeyDown={handleFieldEnter}
                    enterKeyHint="next"
                    autoComplete="given-name"
                    disabled={submitting}
                    {...fieldA11y('firstName')}
                  />
                  {fieldError('firstName')}
                </label>
                <label className="field">
                  <span>{t('delivery.lastName')}</span>
                  <input
                    ref={(el) => { fieldRefs.current.lastName = el; }}
                    name="lastName"
                    value={contact.lastName}
                    onChange={(e) => setContact((c) => ({ ...c, lastName: e.target.value }))}
                    onBlur={(e) => markTouched('lastName', e.target.value)}
                    onKeyDown={handleFieldEnter}
                    enterKeyHint="next"
                    autoComplete="family-name"
                    disabled={submitting}
                    {...fieldA11y('lastName')}
                  />
                  {fieldError('lastName')}
                </label>
              </div>
              <label className="field">
                  <span>{t('delivery.email')}</span>
                  <input
                    ref={(el) => { fieldRefs.current.email = el; }}
                    name="email"
                    value={contact.email}
                    onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))}
                    onBlur={(e) => markTouched('email', e.target.value)}
                    onKeyDown={handleFieldEnter}
                    enterKeyHint="next"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    disabled={submitting}
                    {...fieldA11y('email')}
                  />
                  {fieldError('email')}
                  {emailSuggestion && (
                    <button
                      type="button"
                      className="field-suggest"
                      data-testid="email-suggestion"
                      onClick={() => setContact((c) => ({ ...c, email: emailSuggestion }))}
                    >
                      {t('delivery.emailSuggest', { email: emailSuggestion })}
                    </button>
                  )}
                </label>
              <MarketingOptInCheckbox checked={lockedOptIn ?? marketingOptIn} onChange={setMarketingOptIn} disabled={submitting || lockedOptIn !== null} />
              {ship !== 'odbior' && (
                <label className="field">
                  <span>{t('delivery.phone')}</span>
                  <input
                    ref={(el) => { fieldRefs.current.phone = el; }}
                    name="phone"
                    value={contact.phone}
                    onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))}
                    onBlur={(e) => markTouched('phone', e.target.value)}
                    onKeyDown={handleFieldEnter}
                    // The last field unless the courier address follows it.
                    enterKeyHint={ship === 'kurier' ? 'next' : 'go'}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder={phonePlaceholder(destination.country)}
                    disabled={submitting}
                    {...fieldA11y('phone')}
                  />
                  {fieldError('phone')}
                </label>
              )}

              {ship === 'paczkomat' && destination.channel === 'sendcloud' && (
                <div className="locker-pick" ref={(el) => { fieldRefs.current.point = el; }}>
                  {servicePoint && (
                    <p className="locker-chosen" data-testid="selected-locker">
                      {t('delivery.lockerChosen')} <strong>{servicePoint.name}</strong>
                      {servicePoint.street && (
                        <>
                          {' — '}
                          {[`${servicePoint.street} ${servicePoint.houseNumber}`.trim(), `${servicePoint.postalCode} ${servicePoint.city}`.trim()]
                            .filter(Boolean)
                            .join(', ')}
                        </>
                      )}
                    </p>
                  )}
                  <SendcloudPointPicker
                    key={destination.country}
                    country={destination.country}
                    carrier={destination.carrier}
                    language={locale}
                    chosen={servicePoint !== null}
                    disabled={submitting}
                    onSelect={(p) => {
                      // The request in flight carries the earlier point.
                      if (submitting) return;
                      pushDataLayer(
                        buildEngagementEvent('parcel_locker_point_selected', { locker_name: p.code || p.name }),
                      );
                      setServicePoint(p);
                    }}
                    chooseLabel={t('delivery.chooseLocker')}
                    changeLabel={t('delivery.changeLocker')}
                    unavailableLabel={t('delivery.lockerUnavailable')}
                    describedBy={shownError('point') ? 'delivery-error-point' : undefined}
                  />
                  {fieldError('point')}
                </div>
              )}

              {ship === 'paczkomat' && destination.channel === 'inpost_shipx' && (
                <div className="locker-pick" ref={(el) => { fieldRefs.current.point = el; }}>
                  {locker && (
                    <p className="locker-chosen" data-testid="selected-locker">
                      {t('delivery.lockerChosen')} <strong>{locker.name}</strong>
                      {locker.address && <>{' — '}{locker.address}</>}
                    </p>
                  )}
                  {lockerMapOpen ? (
                    <LockerMapSheet title={t('delivery.chooseLocker')} closeLabel={t('delivery.closeMap')} onClose={closeLockerMap}>
                      <GeowidgetPicker
                        onSelect={(p) => {
                          // The request in flight carries the earlier point.
                          if (submitting) return;
                          // Completion signal: the buyer got through InPost locker
                          // selection (vs. merely picking the paczkomat method in A1).
                          pushDataLayer(
                            buildEngagementEvent('parcel_locker_point_selected', { locker_name: p.name }),
                          );
                          setLocker(p);
                          closeLockerMap();
                        }}
                        language={locale}
                        unavailableLabel={t('delivery.lockerUnavailable')}
                      />
                    </LockerMapSheet>
                  ) : (
                    <button
                      ref={lockerToggleRef}
                      type="button"
                      className="btn btn-ghost locker-toggle"
                      data-testid={locker ? 'change-locker' : 'choose-locker'}
                      onClick={() => setLockerMapOpen(true)}
                      disabled={submitting}
                      aria-describedby={shownError('point') ? 'delivery-error-point' : undefined}
                    >
                      {t(locker ? 'delivery.changeLocker' : 'delivery.chooseLocker')}
                    </button>
                  )}
                  {fieldError('point')}
                </div>
              )}

              {ship === 'kurier' && (
                <>
                  <div className="field-row">
                    <label className="field" style={{ flex: 2 }}>
                      <span>{t('delivery.street')}</span>
                      <input
                        ref={(el) => { fieldRefs.current.street = el; }}
                        name="street"
                        value={address.street}
                        onChange={(e) => setAddress((a) => ({ ...a, street: e.target.value }))}
                        onBlur={(e) => markTouched('street', e.target.value)}
                        onKeyDown={handleFieldEnter}
                        enterKeyHint="next"
                        autoComplete="address-line1"
                        disabled={submitting}
                        {...fieldA11y('street')}
                      />
                      {fieldError('street')}
                    </label>
                    <label className="field" style={{ flex: 1 }}>
                      <span>{t('delivery.building')}</span>
                      <input
                        ref={(el) => { fieldRefs.current.building = el; }}
                        name="building"
                        value={address.building}
                        onChange={(e) => setAddress((a) => ({ ...a, building: e.target.value }))}
                        onBlur={(e) => markTouched('building', e.target.value)}
                        onKeyDown={handleFieldEnter}
                        enterKeyHint="next"
                        disabled={submitting}
                        {...fieldA11y('building')}
                      />
                      {fieldError('building')}
                    </label>
                  </div>
                  <div className="field-row">
                    <label className="field" style={{ flex: 1 }}>
                      <span>{t('delivery.postCode')}</span>
                      <input
                        ref={(el) => { fieldRefs.current.postCode = el; }}
                        name="postCode"
                        value={address.postCode}
                        onChange={(e) => setAddress((a) => ({ ...a, postCode: formatPlPostCode(e.target.value) }))}
                        onBlur={(e) => markTouched('postCode', e.target.value)}
                        onKeyDown={handleFieldEnter}
                        enterKeyHint="next"
                        // Courier delivery is domestic: a Polish 00-000 postcode.
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="00-000"
                        autoComplete="postal-code"
                        disabled={submitting}
                        {...fieldA11y('postCode')}
                      />
                      {fieldError('postCode')}
                    </label>
                    <label className="field" style={{ flex: 2 }}>
                      <span>{t('delivery.city')}</span>
                      <input
                        ref={(el) => { fieldRefs.current.city = el; }}
                        name="city"
                        value={address.city}
                        onChange={(e) => setAddress((a) => ({ ...a, city: e.target.value }))}
                        onBlur={(e) => markTouched('city', e.target.value)}
                        onKeyDown={handleFieldEnter}
                        enterKeyHint="go"
                        autoComplete="address-level2"
                        disabled={submitting}
                        {...fieldA11y('city')}
                      />
                      {fieldError('city')}
                    </label>
                  </div>
                </>
              )}
            </div>
          </div>
          </form>
        )}

        {clientSecret && recapContact && (
          <section className="cart-section delivery-recap" aria-labelledby="delivery-recap-h" data-testid="delivery-recap" data-clarity-mask="true">
            <div className="delivery-recap-head">
              <h2 className="cart-section-label" id="delivery-recap-h">{t('cart.deliveryDetails')}</h2>
              {/* v1: plain card payments only — a gift-card balance order and a
                  private sale keep today's behaviour. */}
              {sentOrderId && !giftCard && !privateSale && (
                <button
                  type="button"
                  className="delivery-recap-edit"
                  data-testid="edit-delivery"
                  onClick={() => void handleEditDelivery()}
                  disabled={editingDelivery || paymentConfirming}
                  aria-describedby="delivery-recap-h"
                >
                  {t('cart.editDelivery')}
                </button>
              )}
            </div>
            <dl>
              <div>
                <dt>{t('cart.delivery')}</dt>
                <dd>{sentRecap?.delivery}</dd>
              </div>
              <div>
                <dt>{t('cart.recipient')}</dt>
                <dd>
                  {`${recapContact.firstName} ${recapContact.lastName}`}
                  <br />
                  {recapContact.email}
                  {ship !== 'odbior' && recapContact.phone && (
                    <>
                      <br />
                      {recapContact.phone}
                    </>
                  )}
                </dd>
              </div>
            </dl>
          </section>
        )}

        <div className="cart-cta" ref={trackCta} tabIndex={-1}>
          {!clientSecret && (
            <div className="cart-cta-total">
              <span className="k">{t('cart.total')}</span>
              {/* !clientSecret here, so `summary` is the estimate by
                  definition — routed through it anyway so every rendered
                  total in this component has exactly one source. */}
              <span className="v">{sumFmt(summary.total)}</span>
            </div>
          )}
          {!clientSecret && <PurchaseAssurance />}
          {clientSecret ? (
            <>
              <h2 className="cart-section-label pay-heading" tabIndex={-1} ref={payHeading} data-testid="payment-heading">
                {t('cart.paymentHeading')}
              </h2>
              <PurchaseAssurance />
              <Elements stripe={stripePromise} options={{ clientSecret, locale: stripeLocale, appearance: STRIPE_APPEARANCE }}>
                <CheckoutForm
                  returnUrl={returnUrl}
                  payLabel={t('cart.payAmount', { amount: sumFmt(payAmount) })}
                  onConfirmingChange={setPaymentConfirming}
                />
              </Elements>
            </>
          ) : (
            <button
              className="btn btn-primary"
              id="checkout"
              data-testid="checkout-button"
              type="submit"
              form={DELIVERY_FORM_ID}
              // Enabled while the form is incomplete on purpose: a tap shows
              // what is missing (handleDeliverySubmit) instead of a dead button.
              disabled={submitting || !linesSettled}
            >
              {t(cardSplit?.cash === 0 ? 'giftBalance.placeOrder' : 'cart.checkout')} <Icon name="arrow" />
            </button>
          )}
          {checkoutError && <p className="pay-error" role="alert">{checkoutError}</p>}
          <p className="fineprint">
            {t.rich('cart.fineprint', richTags)}
          </p>
        </div>
        {!clientSecret && (
          // Phones only (CSS). Same submit as the in-flow button; inert while
          // hidden so it is never a second, invisible tab stop.
          <div
            className={`selbar cart-paybar${ctaBelowView ? ' show' : ''}`}
            data-testid="cart-paybar"
            inert={!ctaBelowView}
          >
            <div className="selbar-inner">
              <div className="selbar-info">
                {/* No room for a visible label next to the button; read it out. */}
                <span className="paybar-label">{t('cart.total')}</span>
                <span className="cnt">{sumFmt(summary.total)}</span>
              </div>
              <div className="selbar-actions">
                <button
                  type="submit"
                  form={DELIVERY_FORM_ID}
                  className="go"
                  data-testid="checkout-button-paybar"
                  disabled={submitting || !linesSettled}
                >
                  {t(cardSplit?.cash === 0 ? 'giftBalance.placeOrder' : 'cart.checkout')} <Icon name="arrow" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── RIGHT: sticky order summary ─────────────────────────────────── */}
      <aside className={`summary${summaryOpen ? ' open' : ''}`}>
        <h3 className="summary-h">{t('cart.summary')}</h3>
        {/* Phones only (CSS): the summary folds to this bar. */}
        <button
          type="button"
          className="summary-toggle"
          aria-expanded={summaryOpen}
          aria-controls="summary-body"
          data-testid="summary-toggle"
          onClick={() => setSummaryOpen((open) => !open)}
        >
          <span className="summary-toggle-label">{t('cart.summary')}</span>
          <span className="summary-toggle-total">{sumFmt(summary.total)}</span>
        </button>
        <div className="summary-body" id="summary-body">
        <ul className="sum-items">
          {lines.map((l) => {
            const p = l.product;
            const cat = CATEGORIES[p.category];
            const name = t(`product.${cat.singularKey}` as Parameters<typeof t>[0]);
            const lineDisplayName = productDisplayName(p, name);
            return (
              <li key={l.id} className="sum-item">
                <Link href={`/${p.category}/${p.id}`} className="sum-item-thumb" aria-label={lineDisplayName}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.image} srcSet={srcSet(p.image)} sizes="56px" alt="" />
                </Link>
                <div className="sum-item-info">
                  <span className="sum-item-name">{lineDisplayName}</span>
                  <span className="sum-item-price">{fmt(priceOfLine(l))}</span>
                </div>
              </li>
            );
          })}
        </ul>
        {/* All four summary figures come from one snapshot (`summary`) so the
            rows always add up: swapping only shipping/total for the server's
            numbers while items stayed client-priced would show a subtotal that
            no longer reconciles with the total below it. */}
        <div className="sum-row">
          <span className="k">{t('cart.pieces')} ({n})</span>
          <span className="v" data-testid="summary-subtotal">{sumFmt(summary.subtotal)}</span>
        </div>
        <div className="sum-row">
          <span className="k">{t('cart.delivery')}</span>
          <span className="v" data-testid="summary-shipping">{summary.shipping > 0 ? sumFmt(summary.shipping) : t('cart.free')}</span>
        </div>
        {summary.shipping > 0 && (
          // Delivery is a flat fee per order: say so where the fee is shown.
          // While the delivery form is up it carries the same sentence on
          // phones, so this copy hides there; in the payment step the form is
          // gone and this is the only one.
          <p className={`sum-note${!clientSecret ? ' sum-note--in-form' : ''}`} data-testid="summary-per-parcel">{t('cart.perParcel')}</p>
        )}
        {/* Phones only (CSS): the expanded summary bar says it too. */}
        {showFreeShip && <FreeShippingProgress net={freeShipNet} toAdd={freeShipToAdd} currency={currency} placement="summary" />}
        {promo ? (
          <div className="sum-row promo-row" data-testid="promo-discount-row">
            <span className="k">
              {t('cart.promo.discountRow', { code: promo.code })}
              {/* Once the PaymentIntent exists (clientSecret), its amount is
                  locked — changing the code here could only desync the display
                  from what Stripe will charge. */}
              {!clientSecret && (
                <button
                  type="button"
                  className="promo-remove"
                  data-testid="promo-remove"
                  onClick={removePromo}
                >
                  {t('cart.promo.remove')}
                </button>
              )}
            </span>
            <span className="v" data-testid="summary-discount">-{sumFmt(summary.discount)}</span>
          </div>
        ) : clientSecret || giftCard ? null : (
          <div className="promo-entry">
            {promoOpen ? (
              <div className="promo-form">
                <input
                  data-testid="promo-input"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder={t('cart.promo.placeholder')}
                  aria-label={t('cart.promo.label')}
                  aria-describedby={promoError ? 'promo-error' : undefined}
                  aria-invalid={promoError ? true : undefined}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void applyPromo();
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-ghost promo-apply"
                  data-testid="promo-apply"
                  disabled={promoBusy || promoInput.trim() === '' || !linesSettled}
                  onClick={() => void applyPromo()}
                >
                  {t('cart.promo.apply')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="promo-toggle"
                data-testid="promo-toggle"
                onClick={() => setPromoOpen(true)}
              >
                {t('cart.promo.have')}
              </button>
            )}
            {promoError && (
              <p className="promo-error" id="promo-error" role="alert" data-testid="promo-error">
                {t(promoErrorKey(promoError))}
              </p>
            )}
          </div>
        )}
        <div className="sum-total">
          <span className="k">{t('cart.total')}</span>
          <span className="v" data-testid="summary-total">{sumFmt(summary.total)}</span>
        </div>
        {!promo && <GiftCardPayment key={giftCardCurrency} card={giftCard} onChange={setGiftCard}
          total={Math.round(total * 100)} currency={giftCardCurrency} locked={submitting || !!clientSecret} confirmed={balancePayment} />}
        <div className="cart-delivery-notice">
          <strong>{t('deliveryNotice.title')}</strong>
          <p>{t('deliveryNotice.p1')}</p>
          <p>{t('deliveryNotice.p2')}</p>
          <p>{t('deliveryNotice.p3')}</p>
        </div>
        </div>
      </aside>
    </div>
  );
}
