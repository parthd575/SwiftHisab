# POS PRD v0.1 — "The POS the owner and the taxman both trust"
Status: DRAFT, to be revised after owner interviews (see `owner_interview_guide.md`).
Date: 2026-11-20. Evidence grade: research was secondary-source only; items tagged [VERIFY] are unconfirmed.

## 1. Decisions taken
| Topic | Decision |
|---|---|
| Market | Ahmedabad/Gujarat first, architected for India-wide |
| Segment | Cafes + full-service dine-in via hybrid mode |
| Team | Funded, 7+ |
| Liquor | Later. Data model allows it (item category, excise tax hooks), no module at launch. Gujarat is dry, so low priority |
| Pricing | Freemium entry + paid "Trust" tier (see §5) |
| Hub | Software-only, runs on customer's own Android device or PC. We publish a certified-device list |
| Aggregators | Middleware via DynoAPI [VERIFY coverage, pricing, SLA, lock-in] with an abstraction layer so we can swap or go direct later |

## 2. Positioning
Zoho gives basic billing away free. Petpooja owns distribution. We win on what owners and tax authorities now care about: **provable, leak-proof, never-down billing**, with transparent pricing and local-language support.

## 3. Product pillars (priority order)
### P0 — MVP (must ship for pilots)
1. **Core billing:** table map, captain ordering, KOT, split/merge/shift, counter quick-bill, GST invoice (5% no-ITC default, composition toggle, bill of supply), FSSAI number on every bill, service charge default OFF and removable.
2. **Outlet Hub (offline-first):** KOT, table state, print queue and the outlet's invoice series live on the LAN. The cloud syncs asynchronously. Kitchen and billing work with no internet.
3. **Invoice integrity:** per-outlet, per-device number blocks, format ≤16 chars (e.g. `A1-D2-26-000123`), FY reset, nightly gap audit. Cancellation = credit note, never delete.
4. **Leakage Guard (Trust tier):** append-only audit log, manager-PIN for void/discount/reprint/price change, owner phone alerts on exceptions, daily cash vs UPI vs POS close.
5. **Printing:** LAN hub to ESC/POS port 9100; Android Capacitor wrapper for USB/BT; iOS handled via the hub, never direct browser printing.
6. **Payments:** single-use dynamic UPI QR with expiry, signed idempotent webhooks, partial/double-pay rules, manual mark-paid with audit.
7. **Language:** Gujarati/Hindi/English UI for captain and kitchen. Jain/Swaminarayan/no-onion-garlic modifiers printed prominently on KOT.
8. **Owner WhatsApp EOD** with exception summary (voids, discounts, cash variance), not only sales totals.
9. **Assisted AI menu import:** photo to draft menu, mandatory human review, dietary tags shown as suggestions only.

### P1 — within 3-6 months of pilot
- Aggregator order intake and item on/off via middleware, plus **payout reconciliation** (order-level match, flag unexplained deductions) [Trust tier].
- KDS web tab, course hold/fire, multi-station routing.
- Customer WhatsApp e-bill with DPDP-grade consent capture.
- GSTR-1 export (invoice-level CSV/JSON), full data export for any customer at any time (anti-lock-in promise).
- Basic inventory and purchase entry (kept light, adoption friction is documented).

### P2
- Multi-outlet analytics, e-invoice (IRP) hook for chains over ₹5 cr, loyalty, liquor module, direct aggregator partnership, ONDC.

## 4. Technical architecture (corrected from the readme)
- **Clients:** PWA for owner/manager/reporting. Captain/cashier use the PWA, with a Capacitor/Android wrapper where direct hardware access is needed.
- **Outlet Hub:** runs on an always-on device. Pairing by QR with a stored IP (don't rely on mDNS). WebSocket over a locally trusted TLS certificate. It is authoritative for KOTs (dedup by client-generated UUIDv7), table state and print queue.
- **Order model:** append-only events per order (item_added, item_voided, kot_fired…) with device ID and hybrid logical clock. Set-union merge. Table settled/merged/shifted is locked to one authoritative device.
- **Cloud:** NestJS, Postgres with tenant/outlet RLS (`SET LOCAL`), Redis fan-out for remote devices, queue for webhooks/WhatsApp/aggregators.
- **Money:** integer paise. Snapshot price, tax rate and HSN/SAC onto each line at order time. Modifiers as normalised rows, JSONB only as display snapshot.
- **Numbering:** counter table with row lock online. Offline device block leases (e.g. 50). Unused numbers are voided and logged.
- **Security:** card data out of scope (gateway tokens only), PITR backups with tested restores, Indian data region, role matrix (owner/manager/cashier/captain), tamper-evident audit chain (hash-linked log).
- **Hardware risk:** the software-only hub means varied devices. Mitigate with a certified list, a built-in diagnostic screen, and remote support tooling.

## 5. Pricing model (hypothesis, test in interviews)
| Tier | Price (hypothesis) | Includes |
|---|---|---|
| Free | ₹0 | Billing, GST invoice, 1 terminal, hub, 1 printer, 30-day history in app, full export |
| Trust | ~₹9,999/yr/outlet [TEST] | Leakage Guard, captain app, KDS, owner WhatsApp EOD, audit trail, Gujarati/Hindi, priority support |
| Growth | ~₹14,999/yr/outlet [TEST] | Aggregator intake + payout reconciliation, e-bills, multi-outlet |
Pass-through, not hidden: WhatsApp message costs billed at cost with a visible meter. Published pricing page with no "call us". Free tier is the Zoho counter; paying customers should be paying for fraud and audit protection.

## 6. Compliance requirements checklist
GST 5% no-ITC / composition / bill of supply; Rule 46 numbering; credit notes; 6-year record retention vs DPDP erasure (legal hold); FSSAI on bill; service charge OFF by default (CCPA 2022, Delhi HC Mar 2025, appeal pending); DPDP consent and 72h breach reporting (build to May 2027 standard); UPI MDR display (0.4% above ₹2,000 pending notification) and gross vs net settlement reconciliation; use a licensed payment aggregator, never hold funds; WhatsApp template approval and opt-in.

## 7. Key risks
| Risk | Mitigation |
|---|---|
| Zoho free tier commoditises basic billing | Free tier matches it; sell trust, not billing |
| Middleware dependency (DynoAPI) | Adapter layer, contract with exit clause, parallel direct-partnership track |
| Petpooja distribution and support network in Gujarat | Pilot-led local support, Gujarati-first onboarding |
| Software-only hub support burden | Certified list, diagnostics, remote tooling |
| Audit-trail positioning invites scrutiny of our own product | Legal review of the immutable-bill promise and customer ToS |
| Unvalidated pain ranking | Owner interviews before final scope |

## 8. Open items [VERIFY]
DynoAPI terms; Zomato/Swiggy certification path; gateway fee schedules (Razorpay/Cashfree/PhonePe); UPI MDR notification date; DPDP penalty timeline; AI OCR accuracy on Gujarati menus; Delhi HC service-charge appeal outcome; Petpooja offline support and real renewal terms.
