# Anna Ciok Ceramics — storefront

E-commerce storefront for one-of-a-kind ceramics by Anna Ciok, plus gift cards.
Live at **[anna-ciok.studio](https://anna-ciok.studio)**. Fine-art prints are sold in a
separate Shopify store ([anna-ciok.com](https://anna-ciok.com)); there is no print code here.

> **Working with AI agents or contributing?** Start at **[AGENTS.md](AGENTS.md)** — the
> canonical project context (architecture, commands, conventions). Volatile feature
> state is in [docs/STATUS.md](docs/STATUS.md); the docs index is
> [docs/README.md](docs/README.md).

## Stack

- **Next.js 16** (App Router, webpack builds only — see AGENTS.md § Build system) · **React 19** · **TypeScript**
- **Cloudflare Workers** via OpenNext (Workers Builds deploys on every push to `main`), with a 15-minute cron in `worker.ts`
- **Supabase** — inventory/reservation state, orders, catalogue tables (`CATALOG_SOURCE=db` in prod), customer accounts (server-only Auth)
- **Stripe** — embedded Payment Element checkout in PLN/EUR/GBP (BLIK, P24, Bizum, cards); webhook-driven fulfilment
- **InPost lockers**, shipped from mainland Spain: **Sendcloud** for ES, PT, FR, DE, BE, NL and IT; Poland keeps the ShipX channel (labels made by hand)
- **next-intl** — four locales: `/` (PL, default), `/en`, `/es`, `/de`; display currency from a `currency_pref` cookie, not the locale
- **Zustand** cart (tokens, no quantities), GA4 + Meta via GTM behind Consent Mode v2

## Quick start

```bash
npm ci
cp .env.example .env.local   # fill in what you need; the file documents every variable
npm run dev                  # http://localhost:3000
```

Without `CATALOG_SOURCE` the catalogue comes from the code registry (`src/lib/products.ts`).

## Commands

```bash
npm run dev        # dev server (webpack)
npm run build      # production build (next build --webpack — non-negotiable)
npm run lint       # eslint
npm run typecheck  # tsc (app + worker)
npm run test       # vitest unit tests
npm run test:e2e   # Playwright @ci specs (hermetic localhost)
npm run preview:cf # OpenNext + Wrangler preview (Workers runtime)
npm run deploy:cf  # build and deploy to Cloudflare Workers
```

Operational scripts (orders CLI, drops, i18n sync, analytics tooling):
[docs/agent-context/scripts-reference.md](docs/agent-context/scripts-reference.md).

## Layout

```
messages/            next-intl catalogs (pl/en/es/de)
public/uploads/      product images (WebP + variants)
supabase/            migrations + pgTAP tests
e2e/                 Playwright specs (@ci / @checkout-edge / @destructive)
scripts/             operational CLIs (orders, drops, i18n, gtm…)
src/
  app/[locale]/      storefront routes (collections, PDPs, koszyk, konto, …)
  app/admin/         studio back-office (Cloudflare Access-gated in prod)
  app/api/           checkout · inventory · webhooks (stripe/sendcloud/inpost/resend) · auth · feeds
  components/        layout/ · shop/ · ui/
  lib/               domain logic (products, pricing, checkout, carriers, marketing, admin)
  server/            server-only integrations (CMS API, paid orders, gift-card balance, Sendcloud sync)
  store/cart.ts      Zustand cart
  styles/            design tokens + site CSS
worker.ts            OpenNext wrapper + cron + Access gate + CmsApi entrypoint
```

## Status

Live in production.
See [docs/STATUS.md](docs/STATUS.md) for the current feature-state snapshot and
[CHANGELOG.md](CHANGELOG.md) for releases (managed by release-please).

**Design source of truth:** the local `design/` folder (gitignored) remains the
visual reference; product images are generated from it via `npm run optimize-images`.
