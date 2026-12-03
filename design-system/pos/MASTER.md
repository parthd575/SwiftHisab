# SwiftHisab Design System — MASTER (source of truth)

Generated with ui-ux-pro-max (`--design-system`, density 8 / motion 3 / variance 3), then **adapted** for an
operational, touch-first POS. Overrides of the generator's defaults are listed at the bottom.

## Product context
Standing-up, one-handed, dim cafes, cheap Android phones/tablets, low training, high stakes per tap.
Surfaces: Captain (phone) · Counter (tablet/PC) · Kitchen KDS (wall tablet) · Owner/Manager (phone).

## Style: a till, not a website
Flat steel greys, solid keys, large money. One memorable thing (the product cards); everything else stays quiet.
1. **Product cards.** White card, soft depth, a solid badge in the category's colour with a picture chosen from the product's name (`shared/lib/pictogram.ts`), bold price, stock bar with the quantity. The whole card adds the item and takes the category's colour once it is on the bill (`shared/ui/ItemKey.vue`, `shared/lib/department.ts`).
2. **Two action colours.** Accent (yellow) = the next step. Green (`pay`) = take money, nothing else. One lit button per screen area. A chosen option is ink-filled (`selected`), never accent.
3. **The bill stays put.** Same side, same big total, same last button on every selling screen. Buttons go quiet, they do not move or disappear while selling.
4. **More on screen.** Slim icon-and-word rail, compact tables and tiles, a number pad for cash on touch screens.

## Tokens (semantic, never raw hex in components; values live in `shared/styles/app.css`)
| Token | Light | Dark | Use |
|---|---|---|---|
| canvas | #E8EBEE | #0E1215 | app background |
| surface | #FFFFFF | #1A2024 | cards, sheets, the bill |
| sunk | #DDE2E6 | #090C0E | inset areas |
| line | #C5CCD3 | #343D44 | borders |
| ink / ink-2 | #11161A / #48515A | #F2F5F7 / #A9B4BD | text / secondary text |
| accent (fill only) | #FFC22E | #FFC22E | next step |
| accent-strong | #7A4A00 | #FFD36B | accent as text, icon or border |
| pay | #0B7A3B | #2FC26E | taking money |
| ok / info / teal / danger (+soft) | green / blue / teal / red | lighter | status + feedback |

Status is **never colour alone**: every status carries an icon + a word.
Table: vacant (circle) · occupied (utensils, accent) · bill printed (receipt, info) · cleaning (sparkles, teal).
Red is reserved for destructive/error so it always means "stop".

## Typography
System UI stack (zero download, offline, Android ships Noto Gujarati/Devanagari). Base 16px, line-height 1.5,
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
| Playfair Display SC / Karla (Google Fonts) | system stack | network cost, offline, no Gujarati glyphs |
| Primary red #DC2626 | yellow #FFC22E | red must mean danger/void |
| Light-only emphasis | light + dark, dark-aware | cafes are dim |

## Pre-delivery checklist
No emoji icons (lucide SVG) · cursor-pointer + pressed feedback · 4.5:1 text contrast (3:1 UI) · visible focus ·
reduced-motion · 375/768/1024 checked · status not by colour alone · errors near the cause, in plain language.
