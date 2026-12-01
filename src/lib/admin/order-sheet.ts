/**
 * The printable one-page order sheet (`/admin/orders/[id]/print`): what the
 * packer needs on paper — the pieces with photos, then who it goes to and
 * where. The parcel size is the bare packing-plan label (`B`, `C + A`), no
 * carton or weight detail; the full breakdown stays in the "Pakowanie" panel.
 *
 * Piece names and photos come from the published catalogue the caller
 * resolved (`catalog`, DB-aware — CMS-created pieces and replacement photos
 * live only there), falling back to the code registry and then to the admin
 * `productRef` for historical rows that no longer resolve.
 */
import { getGiftCardTier } from '@/lib/gift-cards';
import { recommendPacking } from '@/lib/packing';
import { dropLabelSuffix, registryProductById } from '@/lib/products';
import { formatShippingAddress } from '@/lib/shipping-address';
import type { Product } from '@/lib/types';
import type { AdminOrder, OrderItem } from './data';
import { CATEGORY_LABEL, productRef } from './products';

export type OrderSheetItem = { id: string; label: string; image: string | null };

export type OrderSheet = {
  orderId: string;
  createdAt: string;
  items: OrderSheetItem[];
  recipientName: string | null;
  phone: string | null;
  /** Courier/home address, when the order carries one. */
  address: string | null;
  deliveryMethod: string | null;
  /** Gift-card order: the code goes out by e-mail, nothing to pack or ship. */
  digital: boolean;
  /** Locker / pickup-point code the parcel is addressed to. */
  pointCode: string | null;
  /** Point name + address (Sendcloud points only — ShipX stores just the code). */
  pointDetails: string | null;
  /** Packing-plan label, e.g. `B` or `C + A`; null when nothing ships. */
  parcel: string | null;
  /** The packing estimate could not size every piece — check by hand. */
  parcelNeedsReview: boolean;
};

type SheetOrder = Pick<
  AdminOrder,
  | 'id'
  | 'created_at'
  | 'items'
  | 'receiver_first_name'
  | 'receiver_last_name'
  | 'receiver_phone'
  | 'shipping_address'
  | 'delivery_method'
  | 'fulfilment_type'
  | 'inpost_target_point'
  | 'delivery_point'
>;

const clean = (v: string | null | undefined) => v?.trim() || null;

/** The gift-card tier of an order line (`variant = {kind:'giftcard', tierId}`), if it is one. */
function giftCardTierOf(item: OrderItem) {
  const v = item.variant as { kind?: unknown; tierId?: unknown } | null | undefined;
  if (v?.kind !== 'giftcard') return null;
  return getGiftCardTier(typeof v.tierId === 'string' ? v.tierId : item.product_id);
}

/**
 * Gift-card orders are stored with `delivery_method = 'odbior'` too, but the
 * buyer gets the code by e-mail — they are not studio pickups and have no
 * packing sheet.
 */
export function isDigitalGiftCardOrder(order: Pick<AdminOrder, 'items' | 'fulfilment_type'>): boolean {
  if (order.fulfilment_type === 'giftcard') return true;
  return order.items.length > 0 && order.items.every((it) => (it.variant as { kind?: unknown } | null)?.kind === 'giftcard');
}

/** Ceramic line ids — the ones worth resolving against the published catalogue. */
export function ceramicLineIds(order: Pick<AdminOrder, 'items'>): string[] {
  return order.items.filter((it) => it.variant == null).map((it) => it.product_id);
}

function sheetItem(item: OrderItem, catalog: ReadonlyMap<string, Product> | undefined): OrderSheetItem {
  const tier = giftCardTierOf(item);
  if (tier) return { id: item.product_id, label: `Karta podarunkowa ${tier.amountPln} zł`, image: null };

  const product = item.variant == null ? (catalog?.get(item.product_id) ?? registryProductById(item.product_id)) : undefined;
  if (product) {
    return {
      id: product.id,
      label: product.title ?? `${CATEGORY_LABEL[product.category]} Nº${product.num}${dropLabelSuffix(product)}`,
      image: product.image || null,
    };
  }

  // Historical rows (legacy prints, retired test pieces): admin label, no photo.
  const ref = productRef(item.product_id, item.variant);
  return { id: ref.id, label: ref.label, image: ref.image };
}

export function buildOrderSheet(order: SheetOrder, catalog?: ReadonlyMap<string, Product>): OrderSheet {
  const items = order.items.map((it) => sheetItem(it, catalog));
  const digital = isDigitalGiftCardOrder(order);

  const point = digital ? null : (order.delivery_point ?? null);
  const pointCode = digital ? null : (clean(order.inpost_target_point) ?? clean(point?.code) ?? clean(point?.id));
  const pointDetails = point
    ? [
        clean(point.name),
        [point.street, point.house_number].map(clean).filter(Boolean).join(' '),
        [point.post_code, point.city].map(clean).filter(Boolean).join(' '),
        clean(point.country),
      ]
        .filter(Boolean)
        .join(', ') || null
    : null;

  const ships = !digital && order.delivery_method !== 'odbior' && order.items.length > 0;
  const plan = ships ? recommendPacking(order.items.map((it) => it.product_id)) : null;
  const parcel = plan && plan.packages.length > 0 ? plan.planLabel : null;

  return {
    orderId: order.id,
    createdAt: order.created_at,
    items,
    recipientName: [order.receiver_first_name, order.receiver_last_name].map(clean).filter(Boolean).join(' ') || null,
    phone: clean(order.receiver_phone),
    address: digital ? null : formatShippingAddress(order.shipping_address),
    deliveryMethod: order.delivery_method,
    digital,
    pointCode,
    pointDetails,
    parcel,
    parcelNeedsReview: !!plan?.manualReview,
  };
}
