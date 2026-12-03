-- pgTAP tests for 20261203120000_settle_gift_card_sells_only_line_items.sql
-- and 20261203120100_balance_release_cast_piece_status.sql
-- and 20261203120200_prepare_balance_order_trims_hold.sql:
-- a gift-card payment sells only the order's ceramic line items; anything
-- else still held under the order goes back on sale; an aborted or refunded
-- gift-card order releases its pieces; prepare_balance_order trims the hold
-- to the order. Run locally with:
--   supabase test db
-- Every assertion runs inside the BEGIN/ROLLBACK below, so no fixture data
-- persists. Synthetic `tap_sg_*` ids keep fixtures clear of real stock.

begin;
set local search_path to extensions, public, pg_temp;

select plan(13);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- A paid gift-card purchase issues a 400 zł card.
insert into orders (id, currency, subtotal, shipping, total, shipping_method, status, fulfilment_type)
values ('5a000000-0000-4000-8000-000000000000', 'pln', 40000, 0, 40000, 'odbior', 'paid', 'giftcard');
update gift_card_settings set spending_enabled = true;
select issue_gift_card('5a000000-0000-4000-8000-000000000000', 'TAP-SG-CARD');

insert into private_sales (id, token, product_ids, expires_at)
values ('5a000000-0000-4000-8000-0000000000f0', 'tap_sg_tok', array['tap_sg_p1'], now() + interval '1 day');

-- A: a normal order for a1, whose hold still carries a2 (dropped from the cart
-- after a payment-step edit). P: the same shape for a private sale. N: a hold
-- with no ceramic line items at all. D: aborted before payment. R: paid, then
-- fully refunded.
insert into orders (id, currency, subtotal, shipping, total, shipping_method, status, private_sale_id) values
  ('5a000000-0000-4000-8000-00000000000a', 'pln', 10000, 0, 10000, 'odbior', 'pending', null),
  ('5a000000-0000-4000-8000-00000000000b', 'pln', 5000, 0, 5000, 'odbior', 'pending', '5a000000-0000-4000-8000-0000000000f0'),
  ('5a000000-0000-4000-8000-00000000000c', 'pln', 5000, 0, 5000, 'odbior', 'pending', null),
  ('5a000000-0000-4000-8000-00000000000d', 'pln', 5000, 0, 5000, 'odbior', 'pending', null),
  ('5a000000-0000-4000-8000-00000000000e', 'pln', 5000, 0, 5000, 'odbior', 'pending', null);
insert into order_items (order_id, product_id, unit_price, variant) values
  ('5a000000-0000-4000-8000-00000000000a', 'tap_sg_a1', 10000, null),
  ('5a000000-0000-4000-8000-00000000000b', 'tap_sg_p1', 5000, null),
  ('5a000000-0000-4000-8000-00000000000d', 'tap_sg_d1', 5000, null),
  ('5a000000-0000-4000-8000-00000000000e', 'tap_sg_r1', 5000, null);
insert into piece_state (product_id, status, reserved_until, order_id) values
  ('tap_sg_a1', 'reserved', now() + interval '15 minutes', '5a000000-0000-4000-8000-00000000000a'),
  ('tap_sg_a2', 'reserved', now() + interval '15 minutes', '5a000000-0000-4000-8000-00000000000a'),
  ('tap_sg_p1', 'reserved', now() + interval '15 minutes', '5a000000-0000-4000-8000-00000000000b'),
  ('tap_sg_p2', 'reserved', now() + interval '15 minutes', '5a000000-0000-4000-8000-00000000000b'),
  ('tap_sg_n1', 'reserved', now() + interval '15 minutes', '5a000000-0000-4000-8000-00000000000c'),
  ('tap_sg_d1', 'reserved', now() + interval '15 minutes', '5a000000-0000-4000-8000-00000000000d'),
  ('tap_sg_r1', 'reserved', now() + interval '15 minutes', '5a000000-0000-4000-8000-00000000000e');

-- Each order is fully covered by the card (100 + 4 × 50 zł).
select reserve_gift_card(id, 'TAP-SG-CARD', 200) from orders
  where id between '5a000000-0000-4000-8000-00000000000a' and '5a000000-0000-4000-8000-00000000000e' order by id;
select settle_gift_card(id, null, 0) from orders
  where id in ('5a000000-0000-4000-8000-00000000000a', '5a000000-0000-4000-8000-00000000000b',
               '5a000000-0000-4000-8000-00000000000c', '5a000000-0000-4000-8000-00000000000e') order by id;
update orders set status = 'refunded' where id = '5a000000-0000-4000-8000-00000000000e';

-- ── Normal order ────────────────────────────────────────────────────────────
select is(
  (select status::text || ':' || order_id::text from piece_state where product_id = 'tap_sg_a1'),
  'sold:5a000000-0000-4000-8000-00000000000a',
  'the paid line item is sold to the order'
);
select is(
  (select status::text || ':' || coalesce(order_id::text, 'none') || ':' || coalesce(reserved_until::text, 'none')
     from piece_state where product_id = 'tap_sg_a2'),
  'available:none:none',
  'a held piece outside the order goes back on sale'
);
select is(
  (select status::text from orders where id = '5a000000-0000-4000-8000-00000000000a'),
  'paid',
  'the order is paid'
);

-- ── Private sale ────────────────────────────────────────────────────────────
select is(
  (select status::text || ':' || order_id::text from piece_state where product_id = 'tap_sg_p1'),
  'sold:5a000000-0000-4000-8000-00000000000b',
  'private sale: the paid line item is sold to the order'
);
select is(
  (select status::text || ':' || coalesce(order_id::text, 'none') from piece_state where product_id = 'tap_sg_p2'),
  'sold:none',
  'private sale: an extra held piece returns to sold, not to the shop'
);

-- ── No ceramic line items: the hold is sold as before ──────────────────────
select is(
  (select status::text || ':' || order_id::text from piece_state where product_id = 'tap_sg_n1'),
  'sold:5a000000-0000-4000-8000-00000000000c',
  'no line items: every held piece is sold'
);

-- ── Aborted and refunded balance orders release their pieces ───────────────
select is(
  abort_balance_order('5a000000-0000-4000-8000-00000000000d', null),
  true,
  'abort: the unpaid balance order is aborted'
);
select is(
  (select status::text || ':' || coalesce(order_id::text, 'none') from piece_state where product_id = 'tap_sg_d1'),
  'available:none',
  'abort: its held piece goes back on sale'
);
select lives_ok(
  $$ select release_refunded_balance_inventory('5a000000-0000-4000-8000-00000000000e') $$,
  'refund: inventory release runs'
);
select is(
  (select status::text || ':' || coalesce(order_id::text, 'none') from piece_state where product_id = 'tap_sg_r1'),
  'available:none',
  'refund: the sold piece goes back on sale'
);

select is(
  (select balance from gift_cards where code = 'TAP-SG-CARD'),
  15000,
  'the card is debited for the four settled orders only'
);

-- ── prepare_balance_order trims the hold to the order ──────────────────────
-- After a payment-step edit attempt Q holds q1 and q2; the cart now has q1 only.
insert into piece_state (product_id, status, reserved_until, order_id) values
  ('tap_sg_q1', 'reserved', now() + interval '15 minutes', '5a000000-0000-4000-8000-00000000001a'),
  ('tap_sg_q2', 'reserved', now() + interval '15 minutes', '5a000000-0000-4000-8000-00000000001a');
select prepare_balance_order(
  jsonb_build_object(
    'id', '5a000000-0000-4000-8000-00000000001a',
    'currency', 'pln', 'subtotal', 5000, 'shipping', 0, 'total', 5000,
    'shipping_method', 'paczkomat', 'delivery_method', 'paczkomat', 'fulfilment_type', 'inpost',
    'email', 'tap_sg@example.invalid', 'receiver_first_name', 'Tap', 'receiver_last_name', 'Sg',
    'receiver_phone', '+48600000000', 'inpost_target_point', 'KRA010', 'locale', 'pl'
  ),
  '[{"product_id": "tap_sg_q1", "unit_price": 5000, "variant": null}]'::jsonb,
  'TAP-SG-CARD', repeat('c', 64), 50
);
select is(
  (select status::text || ':' || order_id::text from piece_state where product_id = 'tap_sg_q1'),
  'reserved:5a000000-0000-4000-8000-00000000001a',
  'prepare: the cart''s piece stays held'
);
select is(
  (select status::text || ':' || coalesce(order_id::text, 'none') from piece_state where product_id = 'tap_sg_q2'),
  'available:none',
  'prepare: a held piece the cart dropped goes back on sale'
);

select * from finish();
rollback;
