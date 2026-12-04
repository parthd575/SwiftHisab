# SwiftHisab landing page: plan

## Subject, audience, job
SwiftHisab is a browser POS for cafés and restaurants, kirana stores and garages in India.
Readers are owners. The page has one action: **Book a demo**.

## Identity: the counter at opening time
The first screen is a shop counter in morning light: a billing screen, a phone and a thermal printer.
The thermal printer is the signature object and returns in the order journey and the GST section.
Light page, with one dark band (Leakage Guard) and a dark close. Tokens live in `src/styles/app.css`.

| Token | Use |
|---|---|
| paper, white, ink | page ground and text |
| pine | primary buttons, counter, dark bands (`.ledger`) |
| leaf | second half of headings, checks |
| gold | the marked word, the sun, actions on dark |
| `tone-apricot`, `tone-butter`, `tone-mint` | lit panels; never a flat fill |

The "Hisab" in the logo stays periwinkle (#8B8CF8), as requested.
Type: **Anek Latin** for display, **Instrument Sans** for text, system monospace on printed slips. Self-hosted.

## Product screens (to be updated)
Screenshots are listed in `src/lib/trades.ts` and stored in `public/shots`; replace the files to update the hero.
The interactive demos use the `--color-p-*` tokens in `app.css`. Both still show the app's earlier turmeric design.

## Sections
1. Hero: café, kirana and garage take turns (choosing one stops it); the screens, the things on the counter and the notices change, and that business's GST bill prints.
   Glass is used only where there is something behind it: the top bar, the hero switch and notices, and the demo form over the setting sun.
2. Make a bill: the live counter (plays by itself until touched).
3. Table 7, from order to owner: one roll of paper prints as you scroll, then tears off.
4. Three businesses: panels that stack, each with a working demo.
5. Leakage Guard: a bill, a PIN pad and the account book under a lamp. A void needs the PIN and is chained (real SHA-256); editing the book snaps the chain.
6. GST settings: every switch reprints the bill, computed by the app's own `computeInvoice`.
7. Devices: three hand-overs through SwiftHisab (phone to kitchen tablet, computer to printer, barcode camera to UPI code), each device drawn doing its job.
8. Reports, staff and search. Roles are badges that unlock apps (the app's real minimum roles); reports are a wallet of cards, and the CSV is the open one.
9. Questions: each answer leads with one honest word ("Yes", "No", "Not yet").
10. Book a demo: a sunset and a fill-in sentence with a live preview of the WhatsApp message; nothing is sent to a server.
11. Footer: "Hisab barabar.", and the name edge to edge in slices that lock together with the scroll and ripple under the mouse.

## Motion rules
UI feedback 120–220ms, strong ease-out; press scale .97; hover only on fine pointers.
One load moment (the counter is set up and the bill prints) and one long scroll scene (the roll).
Scroll scenes use CSS sticky, so late-loading scripts never move the page; GSAP only drives what is inside.
They need 1024 x 660 or more (`scene:` variant). Phones and reduced motion get plain reading order.
Loops have a pause control or stop after a few runs.

## Cursor
Mouse users get a drawn arrow and a marigold ring that trails it. No ring on touch or under reduced motion.

## Honesty rules
Only built features. No invented customers, quotes, figures or prices. Demo data is labelled.

## Process note
The Taste skill's static kit and finish gate are not used: they forbid the scroll choreography and
bento layout the brief asks for. Its copy and accessibility rules are followed.
