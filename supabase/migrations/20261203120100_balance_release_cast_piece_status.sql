-- abort_balance_order and release_refunded_balance_inventory assign a bare
-- CASE (text) to piece_state.status (enum piece_status), which Postgres rejects
-- at run time: the first aborted or refunded gift-card order would error and
-- roll back. Unnoticed so far because no balance order has reached them, and
-- scripts/test-gift-card-postgres.mjs models status as text. Cast it.
-- Only that expression changes; the rest is the 20260909150000 body.


create or replace function abort_balance_order(p_order_id uuid,p_intent_id text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders;
begin
  select * into o from orders where id=p_order_id for update;
  if not found or o.gift_card_id is null then raise exception 'balance_order_missing'; end if;
  if o.status in ('paid','refunded') then return false; end if;
  if o.payment_intent_id is distinct from p_intent_id then raise exception 'gift_card_payment_mismatch'; end if;
  -- A missing partial-payment PI is ambiguous: creation may have succeeded.
  if p_intent_id is null and o.cash_amount>0 and o.balance_intent_started_at is not null then raise exception 'payment_outcome_unknown'; end if;
  update orders set status='failed',refund_pending_at=null,expiry_claim_at=null where id=o.id;
  perform release_gift_card(o.id,p_intent_id);
  update piece_state set status=(case when o.private_sale_id is null then 'available' else 'sold' end)::piece_status,
    order_id=null,reserved_until=null where order_id=o.id and status='reserved';
  return true;
end;
$$;

create or replace function release_refunded_balance_inventory(p_order_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders;
begin
  select * into o from orders where id=p_order_id for update;
  if not found or o.gift_card_id is null or o.status<>'refunded' then return; end if;
  update piece_state set status=(case when o.private_sale_id is null then 'available' else 'sold' end)::piece_status,
    order_id=null,reserved_until=null where order_id=o.id and status in ('sold','reserved');
end;
$$;
