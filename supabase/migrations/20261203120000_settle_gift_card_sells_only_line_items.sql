-- settle_gift_card sold every piece reserved under the order, not only the
-- order's line items. After a payment-step edit the hold can be wider than the
-- order, so a gift-card payment turned a piece nobody paid for into `sold`.
-- markPaid (Stripe cash path) already sells only the line items; this mirrors it.
-- Only the piece_state section changes; the rest is the 20260909130000 body.

create or replace function settle_gift_card(p_order_id uuid,p_payment_intent_id text,p_cash_received integer)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders; h gift_card_holds; c gift_cards; extra text[];
begin
  select * into o from orders where id=p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  select * into h from gift_card_holds where order_id=o.id for update;
  if not found or h.status='released' then raise exception 'gift_card_hold_missing'; end if;
  select * into c from gift_cards where id=h.card_id for update;
  if h.status='settled' then return o.gift_card_balance_after; end if;
  if o.status not in ('pending','paid') or o.refund_pending_at is not null or o.payment_intent_id is distinct from p_payment_intent_id
    or p_cash_received is distinct from o.cash_amount or (o.cash_amount>0 and p_payment_intent_id is null) then
    raise exception 'gift_card_payment_mismatch';
  end if;
  -- The caller verifies the Stripe event; a full balance payment passes NULL/0.
  -- Debiting, paid status and the journal are one transaction.
  if c.balance<h.amount then raise exception 'gift_card_balance_inconsistent'; end if;
  if o.private_sale_id is not null then perform id from private_sales where id=o.private_sale_id for update; end if;
  -- Validate and sell the complete ceramic bundle in this same transaction.
  -- Print orders have no NULL-variant items and skip this inventory path.
  perform s.product_id from piece_state s where s.order_id=o.id order by s.product_id for update;
  if exists (
    select 1 from order_items i left join piece_state s on s.product_id=i.product_id
    where i.order_id=o.id and i.variant is null
      and not coalesce(s.order_id=o.id and s.status in ('reserved','sold'),false)
  ) then raise exception 'ceramic_reservation_lost'; end if;
  -- Sell exactly what was paid for: the order's ceramic line items, as markPaid
  -- does. A hold can be wider than the order (a payment-step edit hands it to the
  -- next attempt and the cart then drops a line); the extra pieces go back on sale
  -- (private-sale pieces back to sold). No ceramic line items: sell the hold as before.
  if exists (select 1 from order_items where order_id=o.id and variant is null) then
    update piece_state set status='sold',reserved_until=null
      where order_id=o.id and status='reserved'
        and product_id in (select product_id from order_items where order_id=o.id and variant is null);
    with released as (
      update piece_state set status=(case when o.private_sale_id is null then 'available' else 'sold' end)::piece_status,
        reserved_until=null,order_id=null
        where order_id=o.id and status='reserved'
        returning product_id)
    select array_agg(product_id) into extra from released;
    -- markPaid reports this to Sentry (markpaid_released_unpaid_hold); here the
    -- Postgres log is the record. prepare_balance_order now trims the hold, so
    -- this should not fire.
    if cardinality(extra)>0 then
      raise warning 'settle_gift_card_released_unpaid_hold order=% pieces=%',o.id,extra;
    end if;
  else
    update piece_state set status='sold',reserved_until=null where order_id=o.id and status='reserved';
  end if;
  update gift_cards set balance=balance-h.amount where id=c.id returning * into c;
  update gift_card_holds set status='settled',settled_at=now() where order_id=o.id;
  update orders set status='paid',paid_at=coalesce(paid_at,now()),gift_card_balance_after=c.balance where id=o.id;
  if o.private_sale_id is not null then update private_sales set consumed_at=coalesce(consumed_at,now()) where id=o.private_sale_id; end if;
  insert into gift_card_ledger(card_id,order_id,event_key,kind,amount,balance_after)
    values(c.id,o.id,'spend:'||o.id,'spend',-h.amount,c.balance);
  return c.balance;
end;
$$;
