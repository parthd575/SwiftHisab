# SwiftHisab landing page: plan

## Subject, audience, job
SwiftHisab is a browser POS for cafés and restaurants, kirana stores and garages in India.
Readers are owners. The page has one action: **Book a demo**.

## Identity: ledger green
"Hisab" is the account book: a deep bookkeeping green, off-white paper, and marigold for the one action.
Dark sections are layered, not flat: a pine to near-black fall, warm light from one side, fading
account-book rules and fine grain (`.ledger`).

| Token | Value | Use |
|---|---|---|
| paper | #F6F7F4 | page ground |
| ink / ink-2 | #101C18 / #4A5A53 | text |
| carbon / carbon-2 | #0F2A23 / #17372E (base of the layered ground) | hero, Leakage Guard, close |
| gold | #F2B84B | primary action and second headline line on dark |
| blue (a green) | #146B52 | actions and focus on paper |
| pink (peach) / yellow / mint | #F6DDCD / #F3E2AE / #D3E7DB | restaurant, kirana, garage panels |
| void | #BE2A1E | destructive only |

The "Hisab" in the logo stays periwinkle (#8B8CF8), as requested.

Product demos keep the app's own tokens (warm neutrals, turmeric #A16207) so they read as the product.

Type: **Anek Latin** (Ek Type, India; has Gujarati and Devanagari siblings), variable width for display.
**Instrument Sans** for text. System monospace only on printed slips. Self-hosted, no third-party requests.

## Sections
1. Hero: headline + **the real app** (screenshots by screen, with the phone order view).
2. Three trades: tabbed demos (floor map, weighing scale + khata, job board).
3. Follow one order: the single pinned GSAP scroll sequence (stacked on phones / reduced motion).
4. Leakage Guard: void needs a PIN; a real SHA-256 audit chain you can try to tamper with.
5. GST bill builder: toggles drive the app's own `computeInvoice`.
6. Bento: reports, ticket languages, search, barcode, roles, CSV.
7. **Live counter** (tap dishes, send to kitchen, take UPI; runs itself until touched).
8. Questions, including what it does not do yet.
9. Book a demo form (opens WhatsApp with the message written; nothing is sent to a server).

## Motion rules
UI feedback 120–220ms, strong ease-out; press scale .97; hover only on fine pointers.
One page-load moment (headline width), one scroll sequence. Anything looping has a pause control
and stops off-screen. Reduced motion shows final states.

## Cursor
Mouse users get a drawn arrow (green; marigold over anything clickable) and a marigold ring that trails it.
The arrow is a CSS cursor so it never lags. No ring on touch or under reduced motion.

## Honesty rules
Only built features. No invented customers, quotes, figures or prices. Demo data is labelled.

## Process note
The Taste skill's static kit and finish gate are not used: they forbid the scroll choreography and
bento layout the brief asks for. Its copy and accessibility rules are followed.
