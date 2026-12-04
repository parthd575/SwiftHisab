# SwiftHisab Design System — MASTER (source of truth)

Generated with ui-ux-pro-max (`--design-system`, density 8 / motion 3 / variance 3), then **adapted** for an
operational, touch-first POS. Overrides of the generator's defaults are listed at the bottom.

## Product context
Standing-up, one-handed, dim cafes, cheap Android phones/tablets, low training, high stakes per tap.
Surfaces: Captain (phone) · Counter (tablet/PC) · Kitchen KDS (wall tablet) · Owner/Manager (phone).

## Style: the counter, at work
The landing page shows a shop counter from opening to closing. The app is that same counter in use, so it shares the
materials but not the show. The landing has to impress once; staff use the app hundreds of times a day.

**Carried over**
1. **Pine, paper and gold.** The menu and every card are one solid colour (`surface`): no gradients, glows or tints. Light mode has no dark panels; only the sign-in picture is always dark (`night`).
2. **Lit, not flat.** Tinted panels have a light source (`lit` + a `tone-*`). Keys catch light on their top edge.
3. **Real objects, where they say what the thing is.** Bills tear (`tear`), the sign-in page prints bills (`PaperPrinter.vue`), staff are badges, the PIN pad has a display and keys that go down, reports are sheets of paper.
4. **A display face for headings and big money.** Anek Latin, 29 KB, stored with the app so it works offline.
5. **Glass only where something passes behind it:** the desktop top bar. Phones get a solid bar; blur is slow on cheap ones.

**Corners:** small and the same everywhere: cards 8px, controls 6px, dialogs 10px, from the `--radius-*` tokens. No pill-shaped buttons; only switches, progress bars, dots and avatars are round.

**Made for a screen that is open day and night**
- Day: soft paper, never pure white. Night: no near-black, no bright white patches (a chosen option uses `pick`), softer gold and green.
- Colour means something. Stock bars are grey until an item runs low; backgrounds stay neutral, whatever the accent.
- Auto mode is the default: light by day, dark from 7 pm to 7 am, and it never switches while someone is using the screen.

**Left on the landing page:** scenery, loops, scroll effects, custom cursors, anything that moves while someone is selling.

**Unchanged rules**
1. **Product cards.** A badge in the category's colour, bold price, stock bar. The whole card adds the item (`ItemKey.vue`, `department.ts`).
2. **Two action colours.** Accent (gold) = the next step. Green (`pay`) = take money, nothing else. One lit button per area. A chosen option is ink-filled (`selected`), never accent.
3. **The bill stays put.** Same side, same big total, same last button on every selling screen.
   **Payment is taken in the bill itself:** method, cash received and one green key (`PayKeys.vue`), no second step. A paid bill shows a tick (`PaidTick.vue`), the change due and Print bill.
4. **More on screen.** Slim menu, compact tables and tiles, a number pad for cash on touch screens.

## Tokens (semantic, never raw hex in components; values live in `shared/styles/app.css`)
| Token | Light | Dark | Use |
|---|---|---|---|
| canvas | #EAF0EB | #0A1410 | app background |
| surface | #FFFFFF | #14211B | cards, sheets, the bill |
| sunk | #DDE6DF | #070F0B | inset areas |
| line | #C2CFC6 | #30443A | borders |
| ink / ink-2 | #0B2019 / #465A51 | #F0F6F2 / #A6BBB0 | text / secondary text |
| accent (fill only) | #FFC22E | #FFC22E | next step |
| accent-strong | #7A4A00 | #FFD36B | accent as text, icon or border |
| pay | #0B7A3B | #2FC26E | taking money |
| ok / info / teal / danger (+soft) | green / blue / teal / red | lighter | status + feedback |
| s1-s4 | green, gold, blue, orange | lighter | chart series, in this order (checked for colour blindness) |

**The accent the user picks shows on:** buttons, highlights, dashboard tiles (`--ah`) and the first chart series. The values above are Turmeric's. Pay, ok, info, teal and danger never change, because they carry meaning.
Each accent has its own chart series, checked for colour blindness in both modes.

Status is **never colour alone**: every status carries an icon + a word.
Table: vacant (circle) · occupied (utensils, accent) · bill printed (receipt, info) · cleaning (sparkles, teal).
Red is reserved for destructive/error so it always means "stop".

## Typography
Text: system UI stack (zero download, Android ships Noto Gujarati/Devanagari). Headings and big money: `font-display`
(Anek Latin, Latin letters and figures only; Gujarati and Hindi headings use the system face). Base 16px, line-height 1.5,
min 12px captions. Money uses `tabular-nums`. KDS: 20-28px. Numbers formatted en-IN (lakh grouping).

## Layout, touch, density
48px minimum target, 56px for primary actions, >= 8px gap between targets. Mobile-first at 375px, then 768 (tablet
split panes) and 1024. Bottom nav <= 5 items. Safe-area insets respected. No horizontal scroll.

## Interaction rules
- Tap = act (optimistic); verify with a toast, not a modal. Undo toast for reversible actions (remove unsent item).
- Irreversible/sensitive actions (void sent item, cancel, credit note, discount) require explicit confirm + manager PIN.
- Every async control shows loading state; every list has loading/empty/error states.
- Focus ring: 2px, 3:1 contrast, offset 2px, on every control incl. sheets. Sheets use native `<dialog>` (focus trap, Esc).
- Motion 120-200ms ease-out, transform/opacity only, `prefers-reduced-motion` respected.
- Motion goes where it explains a change: theme switch (desktop spreads from the button; phone sweeps down into dark, up into light), sheets, rows moving in a bill or the kitchen, a changed quantity, a paid bill. Adding items and opening screens stay instant.
- Routes are lazy; deep-linkable; back button always works.

## Overrides of generator output (and why)
| Generator said | We use | Reason |
|---|---|---|
| "Funnel (3-step conversion)" landing pattern | app shells + task flows | this is a tool, not a landing page |
| Playfair Display SC / Karla (Google Fonts) | system stack, plus a small local display face | network cost, offline, no Gujarati glyphs |
| Primary red #DC2626 | gold #FFC22E | red must mean danger/void |
| Light-only emphasis | light + dark, dark-aware | cafes are dim |

## Pre-delivery checklist
No emoji icons (lucide SVG) · cursor-pointer + pressed feedback · 4.5:1 text contrast (3:1 UI) · visible focus ·
reduced-motion · 375/768/1024 checked · status not by colour alone · errors near the cause, in plain language.
