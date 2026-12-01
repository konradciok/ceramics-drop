/**
 * The printable one-page order sheet (`/admin/orders/[id]/print`): what the
 * packer needs on paper — the pieces with photos, then who it goes to and
 * where. The parcel size is the bare packing-plan label (`B`, `C + A`), no
 * carton or weight detail; the full breakdown stays in the "Pakowanie" panel.
 */
import { recommendPacking } from '@/lib/packing';
import { formatShippingAddress } from '@/lib/shipping-address';
import type { AdminOrder } from './data';
import { productRef } from './products';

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
  | 'inpost_target_point'
  | 'delivery_point'
>;

const clean = (v: string | null | undefined) => v?.trim() || null;

export function buildOrderSheet(order: SheetOrder): OrderSheet {
  const items = order.items.map((it) => {
    const ref = productRef(it.product_id, it.variant);
    return { id: ref.id, label: ref.label, image: ref.image };
  });

  const point = order.delivery_point ?? null;
  const pointCode = clean(order.inpost_target_point) ?? clean(point?.code) ?? clean(point?.id);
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

  const ships = order.delivery_method !== 'odbior' && order.items.length > 0;
  const plan = ships ? recommendPacking(order.items.map((it) => it.product_id)) : null;
  const parcel = plan && plan.packages.length > 0 ? plan.planLabel : null;

  return {
    orderId: order.id,
    createdAt: order.created_at,
    items,
    recipientName: [order.receiver_first_name, order.receiver_last_name].map(clean).filter(Boolean).join(' ') || null,
    phone: clean(order.receiver_phone),
    address: formatShippingAddress(order.shipping_address),
    deliveryMethod: order.delivery_method,
    pointCode,
    pointDetails,
    parcel,
    parcelNeedsReview: !!plan?.manualReview,
  };
}
