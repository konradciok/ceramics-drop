-- Three locker price zones for shipping from mainland Spain (owner decision
-- 2026-12-11; each currency set independently, never FX-derived):
--   es   — Spain, Portugal                          6 € · 26 zł ·  5 £
--   west — France, Belgium, Netherlands, Italy     10 € · 43 zł ·  9 £
--   eu   — every other destination (DE, PL)        15 € · 65 zł · 13 £ (unchanged)
-- Until now 'es' was Spain alone (10 €) and 'eu' everything else.
--
-- Safe in either order with the Worker deploy of the same merge: the old code
-- ignores the 'west' keys it does not know, and the new code falls back to
-- DEFAULT_LOCKER_SHIPPING (the same prices) until this revision is published.
--
-- shipping_rate_field_keys() gains the 'west' keys; every other case is copied
-- verbatim from 20261124180000_lockers_shipping_rates.sql.

create or replace function shipping_rate_field_keys(p_rate_id text)
returns text[]
language sql
immutable
set search_path = public, pg_temp
as $$
  select case p_rate_id
    when 'domestic' then array[
      'paczkomat_pln', 'kurier_pln', 'odbior_pln',
      'paczkomat_eur', 'kurier_eur', 'odbior_eur',
      'paczkomat_gbp', 'kurier_gbp', 'odbior_gbp'
    ]
    when 'international' then (
      select array_agg(lower(c.code) || '_' || p.pack || '_eur' order by c.ord, p.ord)
        from unnest(array[
          'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR',
          'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
          'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB'
        ]) with ordinality as c(code, ord)
        cross join (values ('framed', 1), ('loose', 2)) as p(pack, ord)
    )
    when 'lockers' then array[
      'es_pln', 'es_eur', 'es_gbp',
      'west_pln', 'west_eur', 'west_gbp',
      'eu_pln', 'eu_eur', 'eu_gbp'
    ]
  end;
$$;

revoke all on function shipping_rate_field_keys(text) from public, anon, authenticated;
grant execute on function shipping_rate_field_keys(text) to service_role;

-- A NEW revision on top of whatever is there, through the regular publish RPC:
-- it validates the payload against the key list above and writes the audit row.
do $$
declare
  v_revision integer;
begin
  perform 1 from shipping_rates r where r.id = 'lockers' for update;

  select coalesce(max(d.revision), 0) + 1
    into v_revision
    from shipping_rate_drafts d
   where d.rate_id = 'lockers';

  with lockers_seed(key, label, value, ord) as (values
    ('es_pln',   'Hiszpania i Portugalia — paczkomat / punkt InPost (PLN)',            '26', 1),
    ('es_eur',   'Hiszpania i Portugalia — paczkomat / punkt InPost (EUR)',            '6',  2),
    ('es_gbp',   'Hiszpania i Portugalia — paczkomat / punkt InPost (GBP)',            '5',  3),
    ('west_pln', 'Francja, Belgia, Holandia, Włochy — paczkomat / punkt InPost (PLN)', '43', 4),
    ('west_eur', 'Francja, Belgia, Holandia, Włochy — paczkomat / punkt InPost (EUR)', '10', 5),
    ('west_gbp', 'Francja, Belgia, Holandia, Włochy — paczkomat / punkt InPost (GBP)', '9',  6),
    ('eu_pln',   'Pozostałe kraje — paczkomat / punkt InPost (PLN)',                   '65', 7),
    ('eu_eur',   'Pozostałe kraje — paczkomat / punkt InPost (EUR)',                   '15', 8),
    ('eu_gbp',   'Pozostałe kraje — paczkomat / punkt InPost (GBP)',                   '13', 9)
  )
  insert into shipping_rate_drafts (rate_id, revision, payload, created_by)
  select
    'lockers',
    v_revision,
    jsonb_build_object('fields', jsonb_agg(
      jsonb_build_object(
        'key', s.key, 'label', s.label, 'type', 'number',
        'value', s.value, 'locale', 'none', 'sourceLocale', 'none'
      )
      order by s.ord
    )),
    'migration:20261211180000_lockers_three_zones'
  from lockers_seed s;

  perform publish_shipping_rate_revision('lockers', v_revision, null);
end $$;
