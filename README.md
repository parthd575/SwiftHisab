<div align="center">

# SwiftHisab

**Fast billing, kitchen tickets and trustworthy reports for cafes and restaurants in India.**

GST-correct invoices · Jain-safe kitchen tickets · an owner dashboard you can actually trust · works on a phone, tablet or desktop

[![CI](https://github.com/parthd575/SwiftHisab/actions/workflows/ci.yml/badge.svg)](https://github.com/parthd575/SwiftHisab/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-24-339933?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)
![Vue](https://img.shields.io/badge/Vue-3-4FC08D?logo=vuedotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)

<img src="docs/screenshots/dashboard-light.png" alt="SwiftHisab owner dashboard" width="900">

</div>

---

## Contents

[Overview](#overview) · [Highlights](#highlights) · [Screenshots](#screenshots) · [Features](#features) · [Business types and the admin](#business-types-and-the-admin) · [Architecture](#architecture) · [Tech stack](#tech-stack) · [Project structure](#project-structure) · [Getting started](#getting-started) · [Configuration](#configuration) · [Scripts](#scripts) · [Testing](#testing) · [API](#api) · [Security and compliance](#security-and-compliance) · [Printing](#printing) · [Roadmap](#roadmap) · [Contributing](#contributing)

## Overview

SwiftHisab is a point-of-sale for independent restaurants and cafes, kirana stores and garages (see [Business types](#business-types-and-the-admin)). The restaurant side is built around how Indian outlets actually run: counter service in the afternoon and captain-led table service in the evening, strict dietary tags (Jain, Swaminarayan, no onion/garlic) on every kitchen ticket, GST-compliant billing, UPI payments, and owners who are rarely in the outlet and need to trust the numbers they see.

It is a Progressive Web App (Vue 3) on a modular Node.js API (Fastify 5) with PostgreSQL 17. There is nothing to install on staff devices and no dedicated hardware to buy.

> **Status:** active development. The core order-to-cash flow, kitchen display, reporting, dashboard and settings are working and tested. See the [roadmap](#roadmap) for what is not built yet (notably offline queueing and live push sync).

## Highlights

- **Leakage Guard.** Voiding an item the kitchen already has, giving a discount, cancelling an order or issuing a credit note requires a manager's staff code and PIN. Every one is written to an append-only, hash-chained audit log, and the owner can verify the chain has not been tampered with.
- **GST done properly.** CGST/SGST on every bill, gap-free per-outlet invoice numbers within GST Rule 46 limits (16 characters, resets each financial year), credit notes instead of deletions, composition-scheme and tax-inclusive pricing, and a GSTR-1 export.
- **Built for the kitchen.** Per-station tickets, hold-and-fire by course, a kitchen display with age-based urgency, and dietary modifiers rendered so they cannot be missed.
- **An owner dashboard that earns trust.** Net sales with previous-period comparison, hourly demand, top items, payment and channel mix, live floor status, and a "needs your attention" list of voids, discounts and reprints.
- **Fast and light.** About 74 KB gzipped for the initial load, every route lazy-loaded, system fonts, and no chart library (charts are hand-built SVG).
- **Made for India.** English, Gujarati and Hindi UI, rupee formatting with lakh grouping, UPI payment QR, FSSAI number on bills, and a service charge that is opt-in per bill (off by default).

## Screenshots

| Floor map (restaurant) | Order on a phone |
| :---: | :---: |
| <img src="docs/screenshots/floor.png" alt="Live floor map" width="520"> | <img src="docs/screenshots/order-phone.png" alt="Order screen on a phone" width="240"> |

| Kirana store: fast sell with weighed items | Garage: job board by stage |
| :---: | :---: |
| <img src="docs/screenshots/kirana-sell.png" alt="Kirana sell screen with a bill in progress" width="520"> | <img src="docs/screenshots/garage-board.png" alt="Garage job board" width="520"> |

| Dashboard (dark) | Settings: printing with live preview |
| :---: | :---: |
| <img src="docs/screenshots/dashboard-dark.png" alt="Dashboard in dark mode" width="520"> | <img src="docs/screenshots/settings-printing.png" alt="Print settings with receipt preview" width="520"> |

| Platform admin: clients | Sign in (same page for every business type) |
| :---: | :---: |
| <img src="docs/screenshots/admin-clients.png" alt="Admin client list" width="520"> | <img src="docs/screenshots/login.png" alt="Sign-in page" width="520"> |

## Features

**Front of house**
- Live floor map with table status, elapsed timers and running totals; configurable floors and tables
- Captain ordering on a phone; counter/takeaway mode on the same screen
- Item modifiers with required choices, add-ons and sizes; an order-level "Jain table" switch
- Table options from the order screen: correct the guest count, move the order to a free table, merge other open tables into one bill; close an unused table in one confirmed tap (straight to free, no cleaning step)
- Quick picks on the order screen: dishes the owner pins first, then the most-ordered of the last 30 days; fuzzy search forgives typos in any language
- Undo for removed items; instant optimistic updates with retry-safe writes

**Kitchen**
- One ticket per station, hold-and-fire by course, kitchen display board (New / Preparing / Ready), alert sound, wake-lock
- Configurable urgency thresholds; print a ticket from the board

**Billing and payments**
- Tax invoices and bills of supply, discounts, optional service charge, round-off on or off
- Split payments across cash, card, UPI and other; UPI intent QR with a signed, idempotent gateway webhook
- Credit notes with automatic refund records; first print is the original, later prints are watermarked duplicates and audited

**Management**
- Menu editor (items, categories, choice groups, per-language names, 86 toggle)
- Staff and roles (owner, manager, cashier, captain) with PIN login and lockout
- **Settings hub:** business profile and **logo upload**, **GST** (scheme, default rate, inclusive pricing, round-off, bulk "apply rate to items"), **printing** (58/80 mm, header/footer, field toggles, copies, auto-print, live preview), **appearance** (light/dark/system with previews, five accent colour themes, text size, English / ગુજરાતી / हिन्दी, keyboard shortcuts on/off), and kitchen/table preferences

**Keyboard and accessibility**
- `/` opens a search palette anywhere: jump to a screen, table, menu item or action, then Enter
- `Alt+1`..`Alt+7` switch screens; `?` lists every shortcut that works on the current screen; shortcuts can be switched off in Settings
- Full counter flow without a mouse: add dishes, `Alt+Enter` send to kitchen, `Alt+B` bill, `Ctrl/Cmd+Enter` generate, `1`-`4` pick the payment method, `Enter` record
- Arrow-key navigation across tables, menu, ticket and kitchen tickets; skip link; screen-reader announcements

**Insights**
- Dashboard with trend, hourly, top-item, payment and channel charts, each with a table view for accessibility
- Subscription: plan, status and days left under Settings and beside the outlet name; a persistent banner and a daily reminder for everyone in the last 7 days; then a 7-day grace period with full access; after that the account is view-only (sign-in, viewing and reprinting bills still work, changes are refused). All dates are calculated on the server, never from the device clock
- Daily close (cash expected, variance, exceptions) and a GSTR-1 export (JSON or CSV)

## Business types and the admin

One platform, three kinds of business. The **super admin** (the SwiftHisab team) sets each client's type (`restaurant`, `garage` or `kirana`); everyone signs in on the same page, and the type returned by `/me` decides which screens load (home screen, navigation, labels, dashboard tiles). Restaurant-only URLs bounce to the right home for other types.

| | Restaurant | Kirana store | Garage |
|---|---|---|---|
| Home | Tables | Sell | Jobs |
| Core flow | Table order, KOT, kitchen, bill | Scan or search, weigh, charge, cash/UPI/credit | Check-in, job card, estimate, approval, labour and parts, bill |
| Also | Counter, kitchen display, guest count, table transfer/merge | Products with barcode and MRP, stock ledger and low-stock alerts, customers with khata (credit) | Vehicles and service history, job board by stage, parts stock |

All three share the same engine underneath: orders, GST invoicing and credit notes, payments (cash, UPI, card, credit), audit log, stock ledger, customers, staff roles, subscription and printing. Quantities can be fractional for measured units (kg, litre, hour); a kirana store sells only what the shelf holds unless its admin turns on *Allow selling below zero stock* in Settings (then the bill shows a warning); stock is always tracked for kirana products.

**Reports** (Reports in the sidebar, managers and owners) are defined once on the server and shown for the business's own type, each with a date range, totals, CSV download and A4 printing:

| | Reports |
|---|---|
| All types | Sales summary, payment methods, sales by staff, GST summary by HSN, invoice register (for the accountant), discounts given, cancelled bills |
| Restaurant | Item and category sales, sales by channel, table performance (guests, spend per guest, time at table), kitchen speed by station, voided items |
| Kirana | Item and category sales, item-wise profit, stock summary, reorder list with last vendor and price, slow-moving stock, customer dues (khata), sales by customer, purchases by vendor |
| Garage | Labour vs parts margin, service-wise sales, parts used, job list with turnaround, open jobs (late ones flagged), service due (vehicles to call back), sales by customer, purchases by vendor |

Vendor payables (what you owe each vendor) and purchase orders are reports too.
Profit is only shown for items that have a buying price; nothing is guessed. Adding a report is one entry in `src/backend/modules/reports/catalog.ts` (columns plus a query).

**Roles.** Each business has an **admin** (the business's top role; `owner` in the database), managers, cashiers and captains. The **super admin** is the SwiftHisab team.

**Super admin** lives at `/admin` (linked from the login page as "SwiftHisab team") with its own sign-in and token that never works on business routes. It lists clients with search and filters, creates a client (type, admin, plan, trial) and hands over a temporary password once, extends or activates subscriptions, suspends a business, resets the admin password, and keeps an activity log. A client's type can be changed freely until its first invoice, after which it needs an explicit, audited override.

**Open as admin.** From a client's page the super admin can open that business as its admin, in a new tab, with full read and write access to its data and settings for one hour. The borrowed session lives in that tab only (it never touches anyone's saved sign-in), cannot be refreshed, shows a red banner on every screen, ignores an expired subscription, and every change made with it is written to the platform audit log with the super admin's name.

**History** (Reports' neighbour in the sidebar) lists every bill, and for a garage every job, with date ranges, search, payment-status, payment-method and amount filters, and a read-only view of any bill (lines, GST, payments, credit notes, who replaced whom) or job (stages, work done, bill). Vehicles and customers have their own history pages with visits, lifetime spend and average bill.

**Vendor orders** (Vendors, kirana and garage and restaurant): place an order with a vendor (or let *Add low-stock items* fill it), receive goods in parts against it (stock goes up, the buying price updates), record the vendor's bill, and pay it in parts; the vendor page shows what you owe. Receipts and payments are append-only: a mistake is a new entry.

**Licences.** Settings has the GST and FSSAI numbers and an upload for each certificate (image or PDF up to 2 MB, kept in the database).

**Auto-translate.** Typing a product, category or service name suggests the Gujarati and Hindi names with the Claude API (set `ANTHROPIC_API_KEY`); the person can edit them.

```bash
npm run admin:create -- admin@swifthisab.local "SwiftHisab Admin" admin-password-1   # first admin (run once)
npm run seed:verticals                                                            # demo kirana + demo garage
```

| Demo | Business code | Sign in |
|---|---|---|
| Kirana store | `demo-kirana` | owner `kirana@pos.local` / `demo-password-1`, or staff `K1` / `3333` |
| Garage | `demo-garage` | owner `garage@pos.local` / `demo-password-1`, or staff `K1` / `3333` |
| Admin | `/admin` | `admin@swifthisab.local` / `admin-password-1` (dev only) |

## Architecture

```mermaid
flowchart LR
  subgraph PWA["Vue 3 PWA"]
    C["Captain (phone)"]
    K["Counter (tablet / desktop)"]
    D["Kitchen display"]
    O["Owner dashboard"]
  end
  PWA -->|"REST /v1 · JWT · Idempotency-Key"| API["Fastify API<br/>modular monolith"]
  API -->|"SET LOCAL app.tenant_id"| PG[("PostgreSQL 17<br/>row-level security")]
  PSP["Payment gateway"] -->|"HMAC-signed webhook"| API
```

**Design decisions that matter**

| Decision | Why |
| --- | --- |
| **Multi-tenancy by row-level security.** Every table carries `tenant_id` and has `FORCE ROW LEVEL SECURITY`; each request runs in a transaction with the tenant set via `SET LOCAL`. The API connects as a non-superuser role. | Tenant isolation is enforced by the database, so a missing `WHERE` clause in application code cannot leak data. |
| **Integer paise, price snapshots.** Money is never a float. Price, tax rate and HSN/SAC are copied onto each order line at order time. | Reports and invoices stay correct after menu changes. |
| **Gap-free invoice numbers from a locked counter row**, not a Postgres sequence. | Sequences leave gaps on rollback; GST requires consecutive numbers. A failed bill does not consume a number. |
| **Append-only financial records.** Invoices, order events and the audit log have `UPDATE`/`DELETE` revoked and blocked by triggers; cancellation is a linked credit note. | A bill can be corrected, never silently altered. |
| **Idempotent writes.** Client-generated UUIDv7 ids plus an `Idempotency-Key` header; writes for one order are serialised on the client. | Flaky Wi-Fi and double taps cannot double-apply an action. |
| **One tax engine, shared.** The same `computeInvoice` runs in the API and in the browser. | The total shown on screen is the total that is printed. |
| **Modular monolith.** Strict module boundaries (`auth`, `outlets`, `catalog`, `orders`, `billing`, `reports`). | Simple to run and deploy now, easy to split later. |

## Tech stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js 24 with native TypeScript type stripping (no build step in development) |
| API | Fastify 5, TypeBox (validation and OpenAPI), Kysely (typed SQL), `pg`, pino |
| Database | PostgreSQL 17, plain SQL migrations |
| Frontend | Vue 3 (`<script setup>`), Vite, Tailwind CSS v4, TanStack Query, vue-router, `vite-plugin-pwa`, lucide icons |
| Shared | Money, GST, invoice numbering, UUIDv7 and settings model, used by both sides |
| Testing | `node:test` against a real PostgreSQL (API), Vitest (frontend) |
| Tooling | npm workspaces, GitHub Actions, Docker Compose for local Postgres |

## Project structure

```text
.
├── src/
│   ├── backend/            Fastify API
│   │   ├── modules/        auth · outlets · catalog · orders · billing · reports
│   │   ├── plugins/        authentication, idempotency
│   │   ├── lib/            db (tenant-scoped transactions), audit chain, approval, errors
│   │   ├── scripts/        migrate · seed · seed-history
│   │   └── test/           integration tests
│   ├── frontend/           Vue 3 PWA
│   │   └── src/
│   │       ├── app/        shell, router, navigation
│   │       ├── shared/     ui · charts · print · api · lib · i18n · styles
│   │       └── features/   auth · floor · order · billing · kds · owner · manage · settings
│   ├── shared/             money, GST, numbering, settings (used by API and UI)
│   └── db/migrations/      SQL migrations
├── docs/                   market blueprint, PRD, interview guide, screenshots
├── design-system/          design tokens and rules
├── .github/workflows/      CI
└── docker-compose.yml      PostgreSQL 17 and Redis (credentials from .env)
```

## Getting started

**Prerequisites:** Node.js 24 (an `.nvmrc` is provided), npm, and Docker (for PostgreSQL).

```bash
# 1. Install
nvm use
npm install

# 2. Start PostgreSQL (5433) and Redis (6380), and configure the API
cp .env.example .env                              # database + Redis credentials for docker compose; choose your own
npm run db:up
cp src/backend/.env.example src/backend/.env      # then set JWT_SECRET, and REDIS_URL to match REDIS_PASSWORD above

# 3. Create the schema
npm run db:migrate

# 4. Create the first super admin (businesses are created by the super admin; there is no public sign-up)
npm run admin:create -- admin@swifthisab.local "SwiftHisab Admin" admin-password-1

# 5. Run the API (http://localhost:3000) and the web app (http://localhost:5173)
npm run dev          # terminal 1
npm run dev:web      # terminal 2

# 6. Load demo data (the API must be running)
npm run seed
npm run seed:history # optional: ~45 days of sales so the dashboard has something to show
```

Open <http://localhost:5173> and sign in with the seeded demo accounts:

| Role | Sign in with |
| --- | --- |
| Admin | email `demo@pos.local`, password `demo-password-1` |
| Manager | outlet code `demo`, staff code `M1`, PIN `2222` |
| Cashier | outlet code `demo`, staff code `K1`, PIN `3333` |
| Captain | outlet code `demo`, staff code `C1`, PIN `1111` |

> These credentials exist only in the development seed. Never run the seed scripts against production data (`seed:history` writes directly to the database).

API documentation (OpenAPI 3) is served at <http://localhost:3000/docs/openapi.json>.

## Configuration

Copy `src/backend/.env.example` to `src/backend/.env`.

| Variable | Description | Default (example file) |
| --- | --- | --- |
| `DATABASE_URL` | Runtime connection, as the non-superuser `pos_app` role | `postgres://pos_app:…@localhost:5433/pos` |
| `MIGRATION_DATABASE_URL` | Owner connection used only by `scripts/migrate.ts` | `postgres://pos:…@localhost:5433/pos` |
| `APP_DB_PASSWORD` | Password the migrator sets for `pos_app` | dev value |
| `JWT_SECRET` | Signs access tokens (use 32+ random characters) | placeholder |
| `PAYMENT_WEBHOOK_SECRET` | HMAC secret for payment webhooks | dev value |
| `CORS_ORIGIN` | Comma-separated allowed origins | `http://localhost:5173` |
| `PORT` / `HOST` | Listen address | `3000` / `0.0.0.0` |
| `LOG_LEVEL` | pino level (`silent` to disable) | `info` |
| `REDIS_URL` | Optional response cache. Empty means no cache. Menu, items, categories, settings, vendors and `/me` are cached and dropped the moment something changes; if Redis is down the API serves from the database | `redis://:…@localhost:6380/0` |
| `ANTHROPIC_API_KEY` / `TRANSLATE_MODEL` | Optional: Gujarati/Hindi name suggestions (Claude API) | empty / `claude-haiku-5-5` |
| `AUTH_RATE_LIMIT_MAX` | Login/refresh attempts per minute per client | `20` |

The web app calls the API directly at `VITE_API_URL` (`src/frontend/.env.development` for `npm run dev`, `src/frontend/.env` for builds), so the API's `CORS_ORIGIN` must list the site's origin.

`docker-compose.yml` runs PostgreSQL and Redis; every credential and port in it comes from the repo-root `.env` (copy `.env.example`), none is written in the file. The same compose file works on a server: set strong values in its `.env`, and point `DATABASE_URL`/`REDIS_URL` at those services. Redis is a cache only (no persistence, least-recently-used eviction).

In production, use real secrets, a managed PostgreSQL, TLS, and a migration role that is not shared with the runtime role.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run db:up` | Start PostgreSQL 17 in Docker |
| `npm run db:migrate` / `db:migrate:test` | Apply SQL migrations (dev / test database) |
| `npm run dev` / `dev:web` | Run the API (watch mode) / the web app |
| `npm run seed` / `seed:history` / `seed:verticals` | Demo restaurant / backfilled sales history / demo kirana and garage |
| `npm run admin:create -- <email> "<name>" <password>` | Create (or reset) a platform admin |
| `npm run typecheck` | Type-check the API and the web app |
| `npm test` / `test:web` / `test:all` | API integration tests / frontend unit tests / both |
| `npm run subscription -w @pos/backend -- <slug> <trial\|active\|past_due\|cancelled> <days> [free\|pro]` | Set a business's plan, status and days left (negative = already ended) |
| `npm run build:web` | Type-check and produce the production PWA in `src/frontend/dist` |

## Testing

The API test suite runs against a **real PostgreSQL**, so row-level security, append-only guards and invoice numbering are exercised for real rather than mocked.

```bash
cp src/backend/.env.test.example src/backend/.env.test
npm run db:migrate:test        # creates and migrates the pos_test database
npm run test:all
```

What is covered: tenant isolation, role and approval rules, order and KOT flows, GST maths (including a randomised property test that totals always reconcile), gap-free numbering under concurrent billing, credit notes and refunds, payment webhook signing and idempotency, audit-chain tamper detection, reports and settings validation. CI runs the same steps on every push and pull request.

## API

REST under `/v1`, documented as OpenAPI. Conventions:

- **Auth:** short-lived JWT access tokens (15 min) and rotating refresh tokens; staff sign in with outlet code, staff code and PIN, admins with email and password.
- **Errors:** RFC 9457 `application/problem+json` with a stable `code` the UI maps to plain language.
- **Retries:** send an `Idempotency-Key` header on writes; replays return the stored response.
- **Ids:** UUIDv7, generated client-side so offline creation can never collide.

| Area | Endpoints (examples) |
| --- | --- |
| Auth | `POST /auth/login` · `/auth/pin-login` · `/auth/refresh` · `GET /me` · `POST /me/password` |
| Setup | outlets, floors, tables, stations, users |
| Catalog | categories, items, modifier groups, `GET /outlets/:id/menu`, `POST /items/bulk-gst` |
| Orders | open, add items, fire KOTs, void, cancel, shift / merge / split, KDS feed |
| Billing | invoice, payments, UPI QR, credit note, print/reprint, payment webhook |
| Reports | daily close, GSTR-1, dashboard overview, audit log and `GET /audit/verify` |

## Security and compliance

| Area | Approach |
| --- | --- |
| Authentication | scrypt-hashed passwords and PINs, account lockout, rate limiting, refresh-token rotation with reuse detection |
| Data isolation | PostgreSQL row-level security, non-superuser runtime role |
| Integrity | Append-only invoices, order events and audit log; hash-chained audit with a verification endpoint |
| Sensitive actions | Manager approval (staff code and PIN) for post-KOT voids, discounts, cancellations, credit notes |
| Payments | Signed (HMAC) idempotent webhooks; no card data is stored |
| Transport and headers | `helmet`, strict CORS, problem-details errors without stack traces |
| GST | Rule 46 numbering, credit notes, CGST/SGST, GSTR-1 export, FSSAI number on every bill |
| Consumer protection | Service charge defaults to off and is chosen per bill (CCPA 2022 guidelines) |

> SwiftHisab is software, not tax or legal advice. Confirm your GST scheme, rates and record-keeping obligations with your chartered accountant. Data-protection duties under the DPDP Act (consent for customer phone numbers, retention) apply before any customer-contact features ship.

## Printing

Bills and kitchen tickets print through the device's **system print dialog**, so any USB, Bluetooth or network printer installed on that device works (58 mm and 80 mm thermal paper supported). Receipt layout (logo, header and footer, GSTIN/FSSAI/HSN, tax breakup, copies) and the kitchen ticket are configured in **Settings → Printing** with a live preview. The first print of a bill is the original; later prints are watermarked **DUPLICATE** and audited. Silent direct-to-printer output (ESC/POS over LAN) is planned with the outlet hub.

## Roadmap

Working today: everything described above. Planned, in rough priority order:

- [ ] Audit-log viewer and custom dashboard date ranges
- [ ] Offline write queue with per-device invoice-number blocks, and live push sync (WebSockets)
- [ ] Outlet hub for LAN kitchen printing and kitchen resilience when the internet is down
- [ ] Zomato / Swiggy order intake through an aggregator middleware, with payout reconciliation
- [ ] WhatsApp e-bills and owner end-of-day summaries, with DPDP-grade consent capture
- [ ] AI-assisted menu import from a photo, with human review
- [ ] Dedicated kitchen role, liquor module (permit-based states), recipe-level inventory
- [ ] Native-speaker review of the Gujarati and Hindi translations

Background reading lives in [`docs/`](docs): the original [market blueprint](docs/readme.md), the [product requirements draft](docs/PRD_v0.1.md) and an [owner interview guide](docs/owner_interview_guide.md). Design tokens and rules are in [`design-system/pos/MASTER.md`](design-system/pos/MASTER.md).

## Contributing

1. Create a branch from `main` and keep changes focused.
2. Use [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
3. Before opening a pull request, run `npm run typecheck && npm run test:all`. Changes to money, tax, numbering, tenancy or audit behaviour need tests.
4. Keep screens accessible: 48 px touch targets, visible focus, status never by colour alone, light and dark themes both checked.

**Security issues:** please report vulnerabilities privately through GitHub's *Security → Report a vulnerability* rather than a public issue.

## License

No licence has been chosen yet; until one is added, all rights are reserved by the author.
