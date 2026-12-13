# Analytics Stack: GA4 + Meta Pixel via GTM

This storefront sends analytics events only to `window.dataLayer`. Google Analytics 4 and Meta Pixel are configured in Google Tag Manager, so app code does not call `gtag()` or `fbq()` directly.

## App Configuration

Copy `.env.example` to `.env.local` and fill:

```bash
NEXT_PUBLIC_GTM_ID=GTM-XXXXXXX
NEXT_PUBLIC_GA4_MEASUREMENT_ID=G-XXXXXXXXXX
NEXT_PUBLIC_META_PIXEL_ID=000000000000000

GCP_PROJECT_ID=your-google-cloud-project-id
GTM_ACCOUNT_ID=000000000
GTM_CONTAINER_ID=000000000
GTM_WORKSPACE_NAME=ACC analytics stack
```

`NEXT_PUBLIC_GTM_ID` controls whether the app loads GTM. If it is empty, no GTM script is injected.

## Event Contract

The app pushes these events:

| Event | When | GA4 purpose | Meta mapping |
| --- | --- | --- | --- |
| `page_view` | initial render and route changes | page reporting | `PageView` |
| `view_item_list` | collection gallery render; once per cart visit when the "same parcel" add-on strip first shows (list `cart_addons`) | ecommerce list view | none |
| `select_item` | product tile opens lightbox | ecommerce product selection | none |
| `view_item` | lightbox displays product | ecommerce product detail | `ViewContent` |
| `add_to_cart` | product is actually added (from the cart add-on strip the item carries `item_list_id`/`item_list_name` = `cart_addons`) | ecommerce add to cart | `AddToCart` |
| `remove_from_cart` | product is removed | ecommerce cart removal | none |
| `view_cart` | cart page renders with items | ecommerce cart view | none |
| `begin_checkout` | checkout button click | checkout start | `InitiateCheckout` |
| `purchase` | confirmed payment / order success | purchase conversion | `Purchase` |
| `login` / `sign_up` | first page load after OAuth (`AuthAnalytics.tsx`) | auth reporting (`method`); the pushed `user_id` is not forwarded — GA4 User-ID is an open follow-up | none |
| `site_engagement` | 30s dwell, language switch, delivery/locker selection, showroom demand, cart CTA/clear, plus the custom events below | engagement reporting | `SiteEngagement` custom event |

`consent_update` is a GTM-internal signal only — pushed by `setConsent()` in `src/components/consent/consent-mode.ts` right after its `gtag('consent','update',...)` call, so GTM's `ACC - Consent Update` trigger can give the two base tags (and Microsoft Clarity) a fresh chance to fire if a visitor accepts consent mid-session rather than arriving with it already granted. Deliberately excluded from `ANALYTICS_EVENTS`, so it's never forwarded to GA4/Meta as a fake event.

**Changing or withdrawing consent (2026-11-27).** The footer's always-visible "Cookie settings" button (and the privacy policy's cookies section) dispatch `CONSENT_OPEN_EVENT`, which reopens `ConsentBanner` with the stored choice shown. Re-picking the choice in force is a no-op (a second `consent_update` would re-fire `ACC - GA4 page_view on consent` and `ACC - Meta PageView`). "In force" compares both the cookie and the consent the current document applied (`window.__ciokConsentApplied`, recorded by the inline default snippet and by `setConsent`), because another tab can change the cookie after a page has loaded its tags. A withdrawal (the document applied `granted`, the visitor picks `denied` — even if another tab already wrote `denied`) runs `setConsent('denied')` — the GCM update, plus `clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' })` and `fbq('consent', 'revoke')` when those globals exist, plus expiry of the first-party `_ga*`/`_gid`/`_gat*`/`_gcl_*`/`_fbp`/`_fbc`/`_clck`/`_clsk` cookies on every parent domain — and then **reloads the page**: a Google tag already loaded keeps sending cookieless pings after a `denied` update, and only a reload returns the page to the container's basic-mode state (no tag loaded). Other open tabs are not told; each one unloads its tags on its own next reject or full page load. Logic and tests: `choiceEffect`, `appliedConsent`, `clearTrackingCookies` in `src/components/consent/consent-mode.ts`; E2E in `e2e/consent-banner.spec.ts`.

**Params never leak between events.** GTM's data model keeps every flat key until a later push overwrites it, and the GA4 event tag reads its params through `DLV - <param>` variables — so without a reset, a `checkout_error`'s `reason`/`status` or a locker's `locker_name` would be sent again with every later event. `pushDataLayer` therefore sets each event-scoped param in `GA4_EVENT_SCOPED_PARAMS` (`src/lib/analytics.ts`) that a push does not carry to `undefined` (GA4 then omits it). The page-scoped `page_path`/`page_title`/`locale` (`PAGE_SCOPED_PARAMS`, set by each route's `page_view`) and the `app_version`/`app_git_sha` stamps stay sticky on purpose. A unit test fails if `GA4_EVENT_PARAMS` in `scripts/gtm-api.mjs` gains a param neither list accounts for — add it to the right one. Before 2026-11-25 nothing was cleared: the BigQuery export for 10–23 Nov shows `filter_status` on 53 `page_view`s, a stale `item_id` on 35 `time_on_page`s and `engagement_type` on page views — when looking further back, filter custom-dimension reports by `event_name` / `engagement_type`.

All custom events ride the single `site_engagement` dataLayer event, distinguished by the `engagement_type` parameter (built by `buildEngagementEvent(type, props)` in `src/lib/analytics.ts`). The GTM container already forwards `site_engagement` generically, so these reach GA4 with **no per-event tag** — register `engagement_type` (and any new param) as GA4 custom dimensions to report on them.

| `engagement_type` | When | Extra params |
| --- | --- | --- |
| `language_change` | PL/EN/ES switch | `from_locale`, `to_locale`, `page_path` |
| `parcel_locker_select` | buyer picks the InPost Paczkomat delivery method | `method`, `page` |
| `courier_select` | buyer picks courier delivery | `method`, `page` |
| `pickup_select` | buyer picks free Warsaw studio pickup | `method`, `page` |
| `parcel_locker_point_selected` | buyer completes InPost locker selection in the Geowidget | `locker_name` |
| `sold_item_view` | buyer clicks an already-sold tile (demand signal for drops) | `item_id`, `item_name`, `item_category`, `price`, `currency` |
| `newsletter_signup_requested` | newsletter POST accepted — step 1 of the double opt-in (a confirmation email was sent; NOT a confirmed subscription — the confirmed-contact count lives in Resend) | `placement` (`footer` \| `sold_pdp` — every sold PDP \| `checkout_success` — the thank-you page after a paid order \| `home_hero` — the home band the hero's secondary action points at \| `shop_empty` — /sklep while nothing is on sale \| `collection_empty` — a collection page while no drop is live). One event, many placements: a new signup surface adds a `placement` value, never a new event |
| `shop_filter` | buyer narrows a ceramic collection view via the status filter (sold/available, `StatusFilter.tsx`) | `filter_status` (`all` \| `available` \| `sold`) |
| `checkout_validation_error` | buyer taps pay (or submits with Enter) while the cart's delivery form is incomplete; the request is not sent and the first invalid field gets focus (`CartView.tsx`) | `fields` (comma-separated invalid field names in on-screen order, e.g. `email,phone,point` — names only, never values). `fields` is in `GA4_EVENT_PARAMS` (`scripts/gtm-api.mjs`) and forwarded since GTM v21 (2026-11-26); GA4 custom dimension "Pola walidacji checkoutu" registered 2026-11-26 (not retroactive) |
| `checkout_form_start` | first focus anywhere in the cart's delivery form, once per page view (`CartView.tsx`) — the top of the form funnel | `page` (`cart`) |
| `checkout_field_error` | buyer leaves a delivery-form field with a non-empty, invalid value (the inline error shows) — once per field and error code per page view (`CartView.tsx`). Together with `checkout_form_start` and `checkout_validation_error` it shows where the form loses buyers | `fields` (one field name, e.g. `email`), `reason` (the error code: `email` \| `phone` \| `postCode` \| `required`). Names and codes only, never what was typed |
| `checkout_edit_delivery` | buyer taps "Zmień" on the payment step and the server hands the checkout back to the delivery form (`CartView.tsx`, `/api/checkout/edit`). The checkout that follows is the same journey, so it does not push a second `begin_checkout` | `page` (`cart`) |
| `checkout_error` | pre-payment `/api/checkout` failure | `reason` (`sold_out` \| `rate_limited` \| `checkout_failed` \| `network_error` \| `response_parse_error` \| `order_conflict` \| `checkout_in_progress`), `status`, `sold_count` |
| `payment_failed` | Stripe PaymentIntent failed/canceled on `/koszyk/return` | `status` (PaymentIntent status; the PI id is never sent). Deduped once per PaymentIntent via `pushPaymentFailedOnce` so refresh / Strict-Mode double-mount doesn't inflate counts. The `status` param preserves granularity (e.g. `canceled` vs. `requires_payment_method`). |
| `time_on_page` | 30 s dwell on a page (`AnalyticsEvents.tsx`) | `engagement_seconds` (always 30), `page_path` (token-redacted) |
| `showroom_product_view` | buyer views a not-for-sale showroom tile (`ProductTile.tsx`) | `item_id`, `item_name`, `item_category`, `price`, `currency` |
| `showroom_view` | showroom section renders, once per page load (`ShowroomViewAnalytics.tsx`) | `count` |
| `showroom_interest_submit` | buyer submits the showroom interest form (`ShowroomInterestForm.tsx`) | `item_id` |
| `cart_clear` | buyer clears the selection bar (`SelectionBar.tsx`) | `item_ids`, `value`, `currency` |
| `cart_cta_click` | buyer clicks the selection-bar "go to cart" CTA (`SelectionBar.tsx`) | `location` (`selection_bar`), `num_items`, `value`, `currency` |
| `market_get_directions` | **main conversion of the El Médano market landing page**, a **dedicated dataLayer event (not `site_engagement`)**: "Get directions" button or the plaza address link (`MarketGallery.tsx` delegated click tracking, `buildMarketDirectionsEvent` in `src/lib/analytics.ts`). Carries `meta.event_name = FindLocation` so Meta receives a standard `FindLocation` event | `placement` (`hero_button` \| `hero_address` \| `visit_button` \| `visit_address`), `page_path`, `locale`, `event_id` |
| `market_add_to_calendar` | El Médano page "Add to calendar" (Google Calendar template link) | `placement` (`hero` \| `visit`), `page_path` |
| `market_photo_view` | El Médano page lightbox shows a showroom piece or lookbook photo — once per item per page load, including arrow/swipe navigation | `item_id` (registry id or `photo-<key>`), `item_name`, `item_category` (`showroom` \| `photos`), `page_path` |
| `market_outbound_click` | El Médano page Instagram / "Shop online" links | `method` (`instagram` \| `shop`), `placement`, `page_path` |

The other `market_*` events (`market_add_to_calendar`, `market_photo_view`, `market_outbound_click`) need **no GTM change**: they ride `site_engagement`, which the container already sends to GA4 and to Meta as the `SiteEngagement` custom event.

**`market_get_directions` does need a container change** (scripted in `scripts/gtm-api.mjs`; publish with `npm run gtm:setup -- --publish`): (1) its name is in `ANALYTICS_EVENTS`, so `ACC - analytics dataLayer events` → `ACC - GA4 event` forwards it to GA4 under its own name, with `placement` added to `GA4_EVENT_PARAMS`; (2) `ACC - meta standard events` now also matches it, so the UI-managed Meta tag sends `FindLocation` (`eventName={{DLV - meta.event_name}}`, `eventID={{DLV - meta.event_id}}`). Then: mark `market_get_directions` as a **key event** in GA4, and build the Meta custom conversion on the standard **FindLocation** event. Verify in GTM Preview + Meta Test Events before the campaign — the Meta tag's product/value properties are empty for this event. Until the container is published the event reaches the dataLayer only.

**Multi-currency:** the money-carrying demand params on `showroom_product_view` / `sold_item_view` / `cart_clear` / `cart_cta_click` are currency-labelled — each sends a `currency` sibling alongside a display-currency amount, so a PLN and a EUR signal are never summed as if they were the same unit (Plan 3, N-5: `docs/superpowers/plans/2026-07-28-analytics-event-correctness.md`).

GA4 ecommerce payloads use:

- `currency`: the buyer's display currency (`PLN`/`EUR`/`GBP`) — derived client-side from `useCurrency()` (`src/components/currency/CurrencyProvider.tsx`, seeded from the `currency_pref` cookie) via `currencyFormatter()` in `src/lib/format.ts`; server-side conversions (`src/lib/marketing/conversions.ts`) use the persisted `orders.currency` column instead. `ANALYTICS_CURRENCY` (`'PLN'`) in `src/lib/analytics.ts` is only a fallback default for callers that omit `currency` explicitly.
- `ecommerce.value`: item subtotal — **excludes shipping**
- `ecommerce.shipping`: shipping cost on purchase
- `order_total`: subtotal plus shipping as a custom parameter
- `transaction_id`: order number for `purchase`
- `items[]`: `item_id`, `item_name`, `item_brand`, `item_category`, `item_variant`, `price`, `quantity`

**`value` convention: GA4 and Meta deliberately differ (F-22 — do not "fix" this).** The GA4 `ecommerce.value` is the **item subtotal (excludes shipping)**; the Meta `value` — both the browser `meta.value` and the server CAPI `custom_data.value` — is the **order total (includes shipping)**. Each channel is internally consistent client↔server (the browser and the webhook send the same figure for the same order), which is what dedup and channel-level revenue reporting need. Equalising the two across channels is not a goal and would break the existing Meta baseline.

**`item_variant` semantics (N-12).** For one-of-a-kind **ceramics** `item_variant` carries the piece number `Nº <num>` — there is no variant axis, every piece is unique, so the "variant" dimension is effectively a per-piece id. Until 2026-11 **fine-art prints** also sold here and carried the real variant label (size / frame) in the same field — when segmenting historical data by `item_variant`, filter by `item_category` first (`fine-art-prints` vs. a ceramic category) or the two meanings mix in one report. Prints now sell at https://anna-ciok.com; the GTM triggers for the retired print-shop events (`shop_sort`, print `shop_filter` values, `print_quick_add_open`) are dead and can be removed at the next container change.

**Revenue float tails are a GA4-side artifact — won't fix (N-11, cosmetic).** GA4's aggregate revenue can display float tails (e.g. `11134.000004`). That is GA4 summing many already-exact per-event values in binary floating point, **not** a per-event defect: the server emits `value = order.subtotal / 100` (grosze summed once as integers, then one division — `conversions.ts`) and the client `sumItems` rounds to 2 dp (`analytics.ts`), so every individual event value is exact. A client-side "sum minor units then divide once" refactor is not possible (client-side items carry major-unit prices only) and is unjustified for a 6th-decimal display artifact.

Meta payloads use standard event names where available and include `event_id` for future browser/server deduplication.

**dataLayer payload reset.** GTM's data model merges every push recursively — arrays too, index by index (`[D]` pushed over `[A, B, C]` reads back as `[D, B, C]`). `pushDataLayer()` therefore pushes `{ ecommerce: null }` and/or `{ meta: null }` right before any event carrying those objects, so a shorter `meta.content_ids` / `meta.contents` (a ViewContent after a 3-piece InitiateCheckout, a retried checkout after a sold piece was dropped) never inherits the previous Meta event's tail.

**Browser advanced matching works per event.** The Meta Pixel template (v2.0.8) re-runs `fbq('init', pixelId, cidParams)` on every fire of a tag that has an advanced-matching list, so `ACC - Meta standard events` attaches the hashed `user_data.em` from `begin_checkout`/`purchase` even though `ACC - Meta PageView` initialised the pixel first without it.

Every event also carries `app_version` (semver from `package.json`) and `app_git_sha` (short git SHA, or `"dev"` for builds without git), stamped by `pushDataLayer()` in `src/lib/analytics.ts` from `NEXT_PUBLIC_APP_VERSION`/`NEXT_PUBLIC_GIT_SHA` (`next.config.ts`) — the same build-time constants already used for the Sentry release and the admin footer badge. The GTM bridge forwards them to GA4 generically like any other param. Registered as event-scoped GA4 custom dimensions 2026-07-27 (`app_version` → "Wersja aplikacji", `app_git_sha` → "SHA commita"), closing the manual follow-up left open by #189 — usable in Explore/reports now. Three further event-scoped dimensions were targeted (audit N-8): `checkout_total` and `shipping_tier` were **registered 2026-07-29** (non-retroactive — they populate from that date forward). `order_total` could **not** be registered as a dimension: GA4 returns `409 ALREADY_EXISTS` because `order_total` is already registered as a **custom metric** ("Suma zamówienia", unit STANDARD — re-verified via the Admin API 2026-11-25; the earlier "archived dimension" diagnosis was wrong). The property lists 17 custom dimensions and 5 custom metrics (19 dimensions since `fields` and `placement` were added 2026-11-26). **Until GTM v19 (2026-11-25) none of `checkout_total` / `shipping_tier` / `order_total` / `sold_count` / `engagement_seconds` / `price` reached GA4** — `ACC - GA4 event` only forwards the params in `GA4_EVENT_PARAMS` (`scripts/gtm-api.mjs`) and they were not on it, so the registered definitions stayed empty. v19 forwards `checkout_total`, `shipping_tier`, `sold_count` and `engagement_seconds`. The money metrics `order_total` and `price` stay unforwarded on purpose: their unit is STANDARD, so GA4 would sum PLN and EUR as one number (purchase revenue + `shipping` already give the order total per currency). Snippets in Task 1 of `docs/superpowers/plans/2026-07-28-ga4-measurement-hygiene.md`.

### Enhanced Measurement ownership (N-3)

**GA4 Enhanced Measurement is the single owner of scroll and form-interaction measurement.** EM `scrollsEnabled` and `formInteractionsEnabled` stay **on**, and the redundant hand-rolled `scroll_depth` and `contact_form_mailto_open` custom events were **removed** from the app 2026-07-28.

The matching GA4-side toggle — turning EM `siteSearchEnabled` **off** — was done **2026-07-29** (`scrollsEnabled`/`formInteractionsEnabled` left **on**). This store has no on-site search, so the live `view_search_results` events were noise from inbound URLs that happen to carry `s`/`q` params; no new ones are collected from that date forward. The change is not retroactive — existing `view_search_results` rows remain in historical reports. The app-side deletions above are independent and already effective.

The newsletter event is **retained** as `newsletter_signup_requested` (see the table above). It is the one form event EM cannot replace: `FooterNewsletterForm`'s `<form>` has no `id`/`name`, so native `form_submit` reports it with an empty `form_id` and it can't be told apart from any other form. The named custom event remains the reliable newsletter-conversion signal.

**SPA page views: the app is the single owner (fixed 2026-11-09).** An audit found GA4 recording ~1.9× the real page views (3,349 `page_view` events for 1,764 distinct views, 25 Oct–8 Nov): Enhanced Measurement's "Page changes based on browser history events" fired on every `pushState`/`replaceState` **in addition to** the app's own `page_view` dataLayer push (`AnalyticsEvents.tsx`, with `send_page_view:false` on the config tag). `pageChangesEnabled` is now **off** (re-verified via the Admin API) so only the app's push counts. Not retroactive — pre-2026-11-09 pages-per-session figures are roughly double. Do not turn it back on. Side effect to be aware of: `PrintShop` filter changes and the token-stripping `history.replaceState` no longer register as page views, which is intended.

Accepted trade-offs — **none of this is retroactive**; historical rows are unaffected and only collection going forward changes:

- **Scroll:** EM `scroll` fires once, at **90%**. The removed custom `scroll_depth` fired at **50% and 90%**, so the 50% mid-page signal is no longer collected.
- **Contact form:** `<form id="contact-form">` (`ContactForm.tsx`), so EM `form_submit` carries `form_id=contact-form` and stays distinguishable in reports — but the custom event's `topic` parameter (which enquiry category the visitor picked) is lost.
- **Site search:** since the toggle was flipped 2026-07-29, existing `view_search_results` rows remain in historical reports and no new ones are collected.

## GA4 Property Configuration

`properties/539909256` (`ceramics`, under the `Shopify` GA4 account — the real production property) audited and corrected 2026-07-27 via the GA4 Admin API:

- **Key events**: only `purchase` (`keyEvents/14989935437`). **Re-verified 2026-11-09:** the Google Ads import on 2026-11-03 had also marked `page_view` and `add_to_cart` as key events (inflating GA4 conversion metrics); both were unmarked and the list is `purchase` only again. Leftover in Google Ads (`2320860086`): the imported `ceramics (web) page_view` / `add_to_cart` actions still exist but have "Include in conversions" off, so they do not drive bidding — optional housekeeping (remove them, and set the auto-created YouTube subscription/follow-on-view actions to secondary). When importing GA4 events into Ads, never mark anything but `purchase` as a key event. Removed `close_convert_lead`/`qualify_lead` (generic lead-gen template defaults, irrelevant to this store) and `view_item`/`add_to_cart`/`begin_checkout` (funnel-diagnostic events, not conversions — view them via Explorations/funnel reports instead; marking them as key events dilutes conversion-rate metrics).
- **Data retention**: `eventDataRetention` and `userDataRetention` both at the 14-month max (event retention was previously stuck at GA4's 2-month default — only affects Explore/funnel/cohort analysis, not standard reports or the Data API, and isn't retroactive).
- **Google Signals**: enabled, for cross-device reporting and demographics/interest breakdowns. Privacy exposure is governed by the existing Consent Mode v2 setup (`src/components/consent/`), not this toggle — a June 2026 GA4 platform change made the `ad_storage` consent signal the real gate for data reaching any linked Google Ads account. **Linked Google Ads accounts (Admin API, 2026-11-09): `2320860086` (the studio's; Shopping campaign `Sales_Shopping_3NOV26_EU` running since 2026-11-03) and `1978961311` (unrecognised — verify ownership or unlink).** GA4 conversions reach Ads through the GA4 `purchase` key-event import; there is no native Google Ads conversion tag in GTM (see Server-side Conversions for the stored click ids).
- **Reporting currency**: `PLN` (previously EUR) — matches `pl`, this store's default/home-market locale. This is the property-level fallback/aggregate-reporting currency only; every ecommerce event already sends its own correct per-transaction `currency` (see the Event Contract section above).
- **BigQuery export**: linked (`bigQueryLinks/ZRQk_XbaTt-X77w36d7Hkw`, project `637824295467`), daily export enabled since 2026-06-19 — verified via the GA4 Admin API 2026-11-02. Run `npm run bq:query` against the linked dataset.

## Google Cloud and GTM API Auth

The GTM and GA4 scripts authenticate with the `gtm-api-deploy` service account:

- Project: `anna-ciok-studio-analytics`
- Service account: `gtm-api-deploy@anna-ciok-studio-analytics.iam.gserviceaccount.com`
- Local key file: `.secrets/gtm-api-deploy.json` (gitignored)

One-time setup:

```bash
gcloud config set project anna-ciok-studio-analytics
gcloud services enable tagmanager.googleapis.com --project anna-ciok-studio-analytics
npm run gtm:key
```

The service account must have access to the GTM container. Grant that in GCP / Google Marketing Platform for the `anna-ciok-studio-analytics` project, or via an admin who can attach the service account to the GTM account programmatically. The GTM **User management** UI only accepts human Google accounts, not `@iam.gserviceaccount.com` emails. It also has GA4 property access (Data API read + Admin API read/write, e.g. custom dimensions) — see `npm run ga4:report` and `docs/analytics-stack.md`'s custom-dimensions notes above.

Then list accessible GTM accounts and containers:

```bash
npm run gtm:list
```

After filling `GTM_ACCOUNT_ID`, `GTM_CONTAINER_ID`, `NEXT_PUBLIC_GTM_ID`, and `NEXT_PUBLIC_GA4_MEASUREMENT_ID` (the Meta Pixel ID is UI-managed, not read by `gtm:setup`):

```bash
npm run gtm:setup
```

The setup creates or updates a GTM workspace named `ACC analytics stack` with:

- triggers `ACC - Initialization`, `ACC - analytics dataLayer events`, `ACC - Consent Update`
- Meta routing triggers `ACC - meta standard events`, `ACC - meta page_view`, `ACC - meta site_engagement` (fire the UI-managed Meta tags)
- the `Page Location - redacted` custom-JS variable (N-1) + one `DLV - <key>` data-layer variable per forwarded event/meta param
- tag `ACC - GA4 config` — native Google tag (`googtag`), `send_page_view:false`, `analytics_storage`
- tag `ACC - GA4 event` — native GA4 Event tag (`gaawe`), `eventName={{Event}}`, `sendEcommerceData` reads the `ecommerce` object natively, `analytics_storage`

The **Meta Pixel tags** (`ACC - Meta PageView`, `ACC - Meta standard events`, `ACC - Meta SiteEngagement`, all `ad_storage`) are **template-managed** — the official Meta Pixel gallery template (`cvt_5RM3Q`) is imported once from the UI, then the three tags are created + trigger/consent-wired via one-off API calls (the GTM API cannot import gallery templates but can create tags of an already-imported one), exactly like `Microsoft Clarity - Official`. There is **no separate `ACC - Meta base` init tag**: the Meta template auto-initialises the pixel on its first fire, so `ACC - Meta PageView` (triggers `ACC - meta page_view` + `ACC - Consent Update`, firing **Unlimited**, `disablePushState:true` to prevent a double PageView on SPA navigation) doubles as init. They are not created by `gtm-api.mjs`; they persist in the container and are captured in the version export.

It does not publish by default. Use GTM Preview / Tag Assistant first, then publish with:

```bash
npm run gtm:setup -- --publish
```

## Verification Checklist

1. Start the site with `NEXT_PUBLIC_GTM_ID` set.
2. Open GTM Preview for the same container.
3. Visit the home page and a collection page.
4. Confirm `page_view` and `view_item_list` appear in the Preview timeline.
5. Open a product lightbox and confirm `select_item` then `view_item`.
6. Add a product and confirm `add_to_cart`.
7. Open the cart and confirm `view_cart`.
8. Click checkout and confirm `begin_checkout`.
9. After the payment flow confirms the order, confirm one `purchase` with one `transaction_id`.
10. Check GA4 DebugView for the GA4 event names.
11. Check Meta Events Manager Test Events for `PageView`, `ViewContent`, `AddToCart`, `InitiateCheckout`, and `Purchase`.

## Container Change Checklist

Whenever the GTM container (`GTM-NPHLG9NR`) tags/triggers change — via `npm run gtm:setup -- --publish` or a manual edit in the GTM UI:

1. In GTM UI → Admin → Container → Export Container, export the newly published version.
2. Save it as `docs/GTM-NPHLG9NR_v<N>.json` (N = the published version number) and remove the previous export file.
3. Confirm every consent-relevant tag still shows `consentSettings.consentStatus: "needed"` in the export, gated on `analytics_storage` (GA4) or `ad_storage` (Meta) as appropriate, **and** that `ACC - GA4 config`, `ACC - Meta PageView`, and `Microsoft Clarity - Official` each fire on two triggers (their own base trigger — `ACC - Initialization` / `ACC - meta page_view` / All Pages respectively — plus `ACC - Consent Update`) — this is what lets them recover if a visitor accepts consent mid-session instead of on load. Post-v17 the GA4 tags are native (`ACC - GA4 config` `googtag` + `ACC - GA4 event` `gaawe`, gated via `consentNeeded()` in `scripts/gtm-api.mjs`); the Meta Pixel tags (`ACC - Meta *`) and `Microsoft Clarity - Official` are **UI-managed** imported template tags **not** managed by `gtm-api.mjs`, so each needs its consent status set by hand in the UI (Meta → `ad_storage`, Clarity → `analytics_storage`).
4. Commit the new export in the same change as the container edit — a stale export is worse than no export.

**F-02 verified 2026-07-25** (event-system-audit): live version was 10, all 4 `ACC - *` tags correctly gated. One gap found in the process: `Microsoft Clarity - Official` — added directly in the GTM UI at some point after the `v3.json` export, outside `gtm-api.mjs` — was live with `consentStatus: notSet`, firing for every visitor regardless of consent choice. Gated it to `analytics_storage` (matching GA4's treatment) and republished as version 12.

**Consent-update re-fire fixed 2026-07-27** (`docs/superpowers/specs/2026-07-27-gtm-consent-refire-design.md`): GTM's Additional Consent Checks only gate a tag at the moment its own trigger fires — a visitor who accepted the cookie banner mid-session (rather than arriving with consent already granted) got no tracking at all for that session, since `ACC - GA4 base`/`ACC - Meta Pixel base` fired on a one-shot `Initialization` trigger and Clarity had the same shape of gap. Added the `ACC - Consent Update` trigger (matching the new `consent_update` dataLayer event from `setConsent()`) as a second firing trigger on all three tags and republished as version 13; export saved as `docs/GTM-NPHLG9NR_v13.json`. **Not verified in GTM Preview before publishing** (Claude in Chrome extension was unavailable; published on explicit user decision) — the community-reported "once per page consumes the firing budget even when blocked" GTM quirk has not been empirically ruled out for the two base tags. If tracking still doesn't recover after a mid-session Accept, check that first.

**N-1 `page_location` redaction — published as version 14 (2026-07-28).** `ga4BaseHtml()` and `ga4BridgeHtml()` in `scripts/gtm-api.mjs` seed a redacted `page_location` into the GA4 config (and refresh it on SPA `page_view`), so GA4 auto-events (`session_start`/`first_visit`) that fire before the app can `history.replaceState` never carry `?order=`/`?payment_intent[_client_secret]=`/`?sale=`/`?preview=`. See `docs/superpowers/plans/2026-07-28-analytics-privacy-token-redaction.md` Task 4. The app-layer `history.replaceState` strip (layer 1, shipped in PR #208) is the primary defence; this GA4-layer redaction (layer 2) closes the auto-event leak path that fires before React runs. Superseded by the Plan 6 native tags (v16/v17 below); `_v13.json` is **retained** as the committed rollback reference for the Plan 6 native-tags migration (`docs/superpowers/plans/2026-07-28-gtm-native-tags-migration.md`).

**Plan 6 native-tag migration (F-03/F-04) — SHIPPED in v17 (2026-07-29); the live container is now v21 (see below).** All four Custom-HTML tags/bridges are gone. **GA4 is native** (published v16): `ACC - GA4 config` (`googtag`, `send_page_view:false`, **Unlimited** firing so `ACC - Consent Update` recovers after a mid-session Accept) + `ACC - GA4 event` (`gaawe`, `eventName={{Event}}`, `sendEcommerceData`) — retires the `google_tag_manager[…].dataLayer.get()` reverse-scan (**F-03**); GA4 client-side user-provided data is **not** sent as a user property (server-side GA4 MP already carries hashed match data). The N-1 `page_location` redaction rides one fresh-evaluated `Page Location - redacted` custom-JS variable referenced by both GA4 tags. **Meta is native** (published v17): the official gallery Pixel template (`cvt_5RM3Q`) with three tags created via one-off API calls — `ACC - Meta PageView` (standard `PageView`, triggers `ACC - meta page_view` + `ACC - Consent Update`, **Unlimited**, `disablePushState:true`; template auto-inits the pixel so no separate base tag), `ACC - Meta standard events` (dynamic `eventName={{DLV - meta.event_name}}`, manual `meta.*` object properties, `eventID={{DLV - meta.event_id}}` = `purchase-<pi>` deduping with server CAPI, advanced matching on the pre-hashed `em` field — **F-04**, replacing the dead `fbq('set','userData')`), and `ACC - Meta SiteEngagement` (custom `SiteEngagement`, `eventID={{DLV - event_id}}`). All Meta tags `ad_storage`/`needed`. Verified before publish by API read-back + static dedup proof (browser `analytics.ts` `meta.event_id` === server `conversions.ts` `purchase-${payment_intent_id}`); **live Meta Test Events / Events Manager dedup + advanced-matching coverage is the post-publish soak check** (24-48h, F-04 close-out). Export of v17 was superseded by the v18–v20 exports and now the v21 export (`docs/GTM-NPHLG9NR_v21.json`). Rollback: republish GTM version 13 (`docs/GTM-NPHLG9NR_v13.json`, last Custom-HTML) — or version 16 to keep GA4 native while reverting only the Meta half.

**v21 — live container (published 2026-11-26).** Versus v20, via `npm run gtm:setup -- --publish` from `main` after #429: new `DLV - fields` variable and `fields` (the invalid delivery-form field names of `checkout_validation_error`, #409) forwarded by `ACC - GA4 event` (24 params). Workspace diff checked against v20 through the GTM API before publishing — only those two entities changed; consent gating of all seven tags re-checked in the export. Export: `docs/GTM-NPHLG9NR_v21.json` (v20 removed per the checklist). Rollback: republish version 20. GA4 custom dimensions registered the same day in the GA4 UI (not retroactive): `fields` → "Pola walidacji checkoutu" and `placement` → "Umiejscowienie" (forwarded since v18 but never registered until then).

**v19 / v20 — published 2026-11-25 (GA4 data-quality pass).** Versus v18, all via `npm run gtm:setup` (`scripts/gtm-api.mjs`): `login` / `sign_up` added to `ACC - analytics dataLayer events` (they never reached GA4 before — 0 events in 90 days); `shipping_tier`, `checkout_total`, `sold_count` and `engagement_seconds` forwarded by `ACC - GA4 event` (new `DLV - *` variables). v19 also forwarded `user_id` as an event param; **v20 (same day) removed it** — GA4's User-ID is a Google tag configuration field, not an event parameter, and the app only knows the user on the one page load after OAuth, so real User-ID needs a signed-in signal pushed before GTM initialises on every load (open follow-up); and a new tag **`ACC - GA4 page_view on consent`** (`gaawe`, `eventName=page_view`, trigger `ACC - Consent Update`, `analytics_storage`, priority 10 so the config tag's 20 runs first). It fixes the landing page view lost to a mid-session Accept: the app's `page_view` is pushed before the banner is answered, so the consent-gated event tag blocks it and GTM never retries — in 10–24 Nov 171 of 677 sessions (25%) had no `page_view` and a "(not set)" landing page. The tag mirrors `ACC - Meta PageView`, which already fired on Consent Update. It re-sends the page the visitor is on **when they click Accept**: page views of earlier SPA navigations before the choice stay lost, so GA4's landing page is the landing page only when Accept happens on it (the common case — the banner shows on the first page). **Verified live 2026-11-25** in Chrome with the consent cookie cleared: before Accept no GA4 hit; on Accept exactly one `page_view` (`dl`/`dp` = the landing page, `ep.locale`), and `time_on_page` carries `epn.engagement_seconds=30`. Note when testing a fresh publish: the browser may run a cached `gtm.js` for up to ~15 min — hard-reload. Its export was replaced by v21's (v18 and v19 removed per the checklist). Rollback from v20: republish version 18.

**v18 — container until 2026-11-25 (published 2026-10-09 with the El Médano `market_get_directions` event, #352).** Versus v17: new `DLV - placement` variable, `placement` forwarded by `ACC - GA4 event`, and the two event triggers extended for the new event. All six tags re-verified 2026-11-02 via the GTM API: GA4 + Clarity gated on `analytics_storage`, the three Meta tags on `ad_storage`, `ACC - GA4 config`/`ACC - Meta PageView`/Clarity each also fire on `ACC - Consent Update`. The v18 export was missing until then (the Container Change Checklist was skipped for v18) and was regenerated from `versions/18` through the API; `v17` was removed per the checklist, `v13` stays as the Custom-HTML rollback reference. **GA4 key event for `market_get_directions` is still pending:** the container forwards the event (4 occurrences in the 30 days to 2026-11-02, verified via the GA4 Data API), but the property's key events are still only `purchase` (verified via the Admin API 2026-11-02), so it is not in key-event conversion reporting. The market it was built for took place on 24 Oct 2026; mark it as a key event only if it should keep counting as a conversion (owner decision).

## Current storefront status

The storefront now uses the live Stripe checkout flow.
On checkout start, the app:
1. emits `begin_checkout`
2. saves a browser-side cart snapshot with `rememberCheckoutForReturn(...)`

On `/koszyk/return`, after Stripe confirms a successful PaymentIntent, the app calls
`pushConfirmedPurchaseFromRememberedCheckout(...)` and then clears the cart.

Those helpers in `src/lib/checkout-analytics.ts` keep the purchase payload intact even after
inventory marks the pieces as sold, and they deduplicate the browser-side `purchase` event so it
fires only once per `payment_intent`.
If the return page has a Stripe-backed `order_id`, pass that through as the analytics
`transaction_id`; otherwise the helper can fall back to `paymentIntent.id`.

## Production Note

The app already implements Google Consent Mode v2 (`src/components/consent/`): defaults are denied and registered in a `beforeInteractive` script before GTM loads, and the consent banner calls `gtag('consent', 'update', …)` on the user's choice. The app event contract is consent-agnostic; GTM decides whether GA4 and Meta tags fire once consent state is known. Confirm the GA4/Meta tags in the container respect the consent signals before publishing ad/analytics tags live.

## Official References

- Google Tag Manager API developer guide: https://developers.google.com/tag-platform/tag-manager/api/v2/devguide
- Google Tag Manager custom event trigger help: https://support.google.com/tagmanager/answer/7679219
- GA4 recommended ecommerce events: https://developers.google.com/analytics/devguides/collection/ga4/reference/events
- Meta Pixel standard events: https://developers.facebook.com/docs/meta-pixel/reference#standard-events

## Server-side Conversions

The Stripe webhook fires `Purchase` (Meta CAPI) and `purchase` (GA4 Measurement Protocol) on a newly-paid order, deduplicated by the PaymentIntent ID:

- **Meta CAPI event_id**: `purchase-<payment_intent_id>` — matches the browser `event_id` emitted at order confirmation, so Meta deduplicates the pixel event and the server event into one.
- **GA4 transaction_id**: `<payment_intent_id>` — same value used in the browser `purchase` event.
- **Consent gate**: both calls are skipped when `orders.marketing.consent !== 'granted'` (captured from the buyer's cookie state at checkout time).
- **PII hashing**: email, phone, name, address fields are SHA-256 hashed per Meta spec before transmission (`hash.ts`). `zp` drops spaces and the dash (`30-001` → `30001`); `ct` drops spaces and punctuation; `ph` keeps an international number as typed and completes a bare 9-digit number with the destination's calling code (PL `48`, ES `34`; PL when the destination is unknown). `country` falls back from the courier address to `orders.delivery_country`, then to `pl` for an InPost locker order (lockers carry no address); studio pickup sends none.
- **Graph API version**: `GRAPH_API_VERSION` in `meta-capi.ts` (kept in lockstep with `scripts/debug-meta-capi.mjs`, enforced by a unit test). Meta removes each version about two years after release — bump it before the version in use reaches its removal date.
- **Google Ads click ids (`gclid` / `gbraid` / `wbraid`)**: captured at checkout into `orders.marketing` (jsonb, no migration) from the Google tag's `_gcl_aw` / `_gcl_gb` cookies, falling back to URL params (`collectMarketingCookies`, validated by `sanitizeGoogleClickId`). Stored **only under granted consent** — a denied checkout nulls them like fbp/fbc. **Nothing sends them yet**: Google Ads currently gets conversions via the GA4 `purchase` key-event import. They exist so a server-side / offline Ads conversion upload (or an attribution audit) is possible later for orders that already happened; click ids expire after 90 days. Not yet verified that the live container writes `_gcl_aw` (GTM has no Conversion Linker tag; the Google tag may or may not set it) — check on the first real paid click, and add a Conversion Linker tag if the field stays null.
- **GA4 session stitching**: the MP `purchase` / `refund` carry `session_id` so the event lands in the buyer's session (and inherits its source). It is read at checkout from the `_ga_<streamId>` cookie by `parseGaSessionId` (`context.ts`), which handles both the legacy `GS1.1.<sid>.…` and the current `GS2.1.s<sid>$o…$g…` format. Until 2026-11-25 only GS1 was parsed, so every order since Google's GS2 rollout stored the raw `s<sid>$o1$g1$…` segment and every MP purchase went out with an invalid `session_id` — the ones that reached GA4 before the browser hit landed in "(not set)". `normalizeGaSessionId` now also runs on the checkout input and at MP send time, recovering the id from those already-stored segments and dropping anything unrecognisable rather than sending it.
- **Email links carry UTMs**: app-sent emails tag storefront links via `withEmailUtm` (`src/lib/email-utm.ts`): `utm_medium=email`, `utm_source=transactional|newsletter`, `utm_campaign=abandoned_checkout|newsletter_welcome|order_shipped`. Mail apps strip the referrer (the Gmail app arrives as `android-app://com.google.android.gm/`), so untagged links landed as "(not set)" / Unassigned. Hand-sent Resend broadcasts should keep using `utm_source=newsletter&utm_medium=email`.
- **App version**: the GA4 MP `purchase` event also includes `app_version`/`app_git_sha`, threaded through `ConversionsDeps` from the same `NEXT_PUBLIC_APP_VERSION`/`NEXT_PUBLIC_GIT_SHA` build-time constants as the client-side events.

New runtime secrets required:

| Secret | How to set | Description |
|--------|-----------|-------------|
| `META_CAPI_ACCESS_TOKEN` | `wrangler secret put META_CAPI_ACCESS_TOKEN` | Meta system-user token with `ads_management` + CAPI scope |
| `GA4_API_SECRET` | `wrangler secret put GA4_API_SECRET` | GA4 Admin → Data Streams → Measurement Protocol API secrets |
| `META_TEST_EVENT_CODE` | `wrangler secret put META_TEST_EVENT_CODE` | Optional; set during validation only, remove before going live |

### Diagnosing Meta CAPI failures

`meta capi purchase http error <status>` in Sentry means the webhook's server-side Purchase call to
Meta's Graph API failed — `extra.response_body` on that Sentry event has Meta's exact error message.
To check *why* directly against the Graph API (credentials mismatch vs. a bad payload vs. a transient
Meta-side error), use `scripts/debug-meta-capi.mjs`:

```bash
# Check the values currently in .dev.vars / .env.local:
npm run debug:meta-capi

# Check the values actually deployed on the Worker (wrangler secret values can't be
# read back — you need the token from wherever you generated/stored it):
META_CAPI_ACCESS_TOKEN=<prod token> npm run debug:meta-capi -- --pixel-id <prod NEXT_PUBLIC_META_PIXEL_ID>

# Also fire one real diagnostic event (requires a Test Events code — never sends live):
npm run debug:meta-capi -- --send --test-event-code <code from Events Manager>
```

Prefer the `META_CAPI_ACCESS_TOKEN` env var over `--token` — CLI arguments land in shell history and are
visible to `ps` while the process runs. The script prints an explicit verdict (invalid token / credentials
mismatch / payload rejected / inconclusive) rather than treating every failure as a credentials problem.

## Microsoft Clarity (heatmaps / session recordings)

Clarity is added **through GTM**, not in app code, so it stays consent-gated alongside GA4/Meta.
Clarity natively honors Google Consent Mode v2 (`analytics_storage` / `ad_storage`), which the app
already drives via `src/components/consent/`. EEA/UK/CH consent enforcement is live (since 2025-10-31),
so gating is mandatory.

1. Create a Clarity project → copy the **Project ID**.
2. Clarity → **Settings → Setup → Advanced → Cookies = OFF** so `_clck` / `_clsk` are only set after consent.
3. GTM → add the official **Microsoft Clarity** tag template (Template Gallery), set the Project ID,
   trigger **All Pages**, and add a **Consent check requiring `analytics_storage`** on the tag.
4. Re-export the updated container to `docs/GTM-NPHLG9NR_v*.json` (keep the repo as the source of truth).
5. Verify in DevTools → Application → Cookies: `_clck` / `_clsk` appear **only after Accept**, absent after Reject.

**Withdrawal:** Microsoft makes the site owner responsible for telling Clarity about a consent change so it can remove the cookies it set ([Consent Mode](https://learn.microsoft.com/en-us/clarity/setup-and-installation/consent-mode)). `setConsent('denied')` therefore calls `consentv2` with both types `denied` when Clarity is loaded; per the [ConsentV2 page](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-consent-api-v2) Clarity then deletes its cookies, ends the session and continues in no-consent mode until consent is given again. The app does not send `consentv2` on Accept — Clarity is expected to pick up `granted` from GCM ([Support for GCM](https://learn.microsoft.com/en-us/clarity/setup-and-installation/cookie-gcm) says no extra change is needed). A third-party write-up (ceaksan.com, Sept 2026) observed that this GCM path does not connect when Clarity loads through GTM. **Verified on production 2026-11-27 (container v21) — it does connect here:**
- **Check used:** run `clarity('metadata', (d, u, c) => console.log(c), false, true, true)` in the console.
- **After Accept:** Clarity reported `{source: 2, ad_Storage: 'granted', analytics_Storage: 'granted'}`. The test started from a withdrawn state, so no Clarity cookie was left. `source: 2` is the GCM path; `6` would mean consent read from an old `_clck` cookie. These source codes come from the same third-party read of `clarity.js` 0.8.69; Microsoft does not document them.
- **After footer "Cookie settings" → Reject and the reload:** `window.clarity` was undefined, and `_clck`, `_clsk`, `_ga`, `_ga_*` and `_fbp` were gone. Only `ciok_consent=denied`, `currency_pref`, `NEXT_LOCALE` and `__stripe_mid` remained.

If a later container or `clarity.js` change breaks the GCM path, `analytics_Storage` stays `denied` after Accept. The fix then is a GTM Custom HTML tag that sends `consentv2` on `consent_update`.

### Events, session tags and masking (app side)

The tag itself stays in GTM. The app only *talks to* Clarity through `src/lib/clarity.ts`. Its helpers are `clarityEvent`, `claritySet` and `clarityUpgrade`. Only the consent-gated GTM tag creates `window.clarity`; the app must never stub that global itself. Every call passes two checks:

- **Consent at call time.** A call is sent only while the `ciok_consent` cookie reads `granted`; otherwise it is dropped and never replayed. The cookie is read at the moment of the call, not taken from "the SDK is loaded". A buyer can accept in one tab and withdraw in another: only the withdrawing tab reloads, and the other keeps a live `window.clarity`. The withdrawal signal itself (`consentv2` in `setConsent`) bypasses this gate.
- **SDK readiness.** GTM loads after hydration, so a consented `view_item` on a landing page or a `purchase` on the Stripe return page can come before the SDK. Such calls wait in a queue of at most `CLARITY_QUEUE_MAX` calls. The queue is checked every 250 ms and delivered in order once `window.clarity` exists. It is dropped as soon as consent is no longer `granted`, or after 30 s without the SDK (a blocker, for example).

- **Events, mirrored centrally.** `pushDataLayer` (`src/lib/analytics.ts`) mirrors an allowlist to `clarity('event', name)`, by name only and never the payload:
  - the funnel events `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `begin_checkout` and `purchase` (`CLARITY_FUNNEL_EVENTS`);
  - the `site_engagement` types `checkout_validation_error` and `payment_failed` (`CLARITY_ENGAGEMENT_EVENTS`), sent under their `engagement_type`, not as `site_engagement`.

  `begin_checkout` also calls `clarity('upgrade', 'begin_checkout')`, so checkout sessions are kept in full instead of sampled. Add a new mirrored event to these lists, not as a component-level call.
- **Session tags.** `ClaritySessionTags` sets two tags on every page view and again when consent is granted mid-page (`CONSENT_CHANGE_EVENT`):
  - `currency`: the display currency;
  - `drop`: the drops on sale now, from `getActiveDropIds()`, a request-scoped read of active `drops` rows. Its value is sorted, comma-joined ids, `none` between drops, or `unknown` when the read failed (`dropTagValue`).

  The layout renders it through `ClarityDropTag` inside `<Suspense fallback={null}>`, so the read streams after the page and never delays it.
- **Masking.** Clarity masks input values by default, but not text that echoes personal data. Containers that render it carry `data-clarity-mask="true"`:
  - the cart's delivery `<form>`, with the email-domain hint and the chosen point's address;
  - the payment step's delivery recap (name, email, phone);
  - the signed-in `/konto` panel and `/konto/zamowienia/[id]`;
  - the gift-card balance confirmation `/koszyk/potwierdzenie` (order id, amounts, remaining card balance).

  `koszyk/return` shows no personal data. Stripe's PaymentElement is a cross-origin iframe and is not recorded. Any new surface that prints a name, email, phone, address or order id needs the same attribute.
- **No PII in Clarity calls.** Never pass an email, name, address, phone, order number or payment id to a Clarity helper. Clarity events and tags are visible to everyone with access to the project. `analytics.test.ts` asserts that the mirrored calls carry no email, order number or field list.
- **Recordings and URLs.** Clarity records page URLs, referrers and clicked URLs, and the page attributes cannot mask them. Sensitive query parameters reach two pages:
  - `/koszyk/return?payment_intent=…&payment_intent_client_secret=…`. The page strips both once read (`stripUrlParams`), so later navigations carry a clean referrer, but the first recorded URL can include them.
  - `/koszyk/potwierdzenie?order=…&receipt=…`. The receipt is the signed link to the confirmation and stays in the URL. The page sets `referrer: no-referrer`, so the next page does not inherit it.

  The private-sale `sale` and CMS `preview` tokens are stripped from the address bar on arrival (`e2e/analytics-token-leak.spec.ts`).

  **Operator action:** Clarity masks URL parameters only on request to Clarity support (see [Clarity FAQ, "Does Clarity support masking URL parameters?"](https://learn.microsoft.com/en-us/clarity/faq)): email clarityMS@microsoft.com with the project id `x4ijmp7qch` and the parameter names `payment_intent`, `payment_intent_client_secret`, `order`, `receipt`, `sale` and `preview`. Names are case-sensitive. The masking applies project-wide, to page URLs only, not to referrer or clicked URLs, so the `no-referrer` policy and the address-bar strips above remain needed.

The privacy policy (`privacy.s5*`) names GA4, the Meta Pixel and Clarity and links each provider's privacy notice. Microsoft's [disclosure guidance](https://learn.microsoft.com/en-us/clarity/setup-and-installation/privacy-disclosure) asks for that link. The policy also describes the consent-gated server-side Purchase to GA4 MP and Meta CAPI (`src/lib/marketing/conversions.ts`), including which hashed fields go to Meta. Update that copy if a tag or a CAPI field changes.

## Search Console & Bing (verification — no tracking tag)

Verify by **DNS domain property** (covers all subdomains + http/https), not an HTML/tracking tag:

1. **Google Search Console** → add property **Domain** (`anna-ciok.studio`) → copy the
   `google-site-verification=…` TXT record → add it at **OVH DNS** (alongside the existing DMARC record) → Verify.
2. **Bing Webmaster Tools** → add site → **Import from Google Search Console** (zero extra config).
3. Submit the sitemap in both: `https://anna-ciok.studio/sitemap.xml` (generated by `src/app/sitemap.ts`).

A code-based fallback exists if DNS is ever impractical: Next.js `metadata.verification` in
`src/app/[locale]/layout.tsx` (`verification: { google, other: { 'msvalidate.01': … } }`). DNS is preferred.
