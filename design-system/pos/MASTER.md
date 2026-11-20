# SwiftHisab Design System — MASTER (source of truth)

Generated with ui-ux-pro-max (`--design-system`, density 8 / motion 3 / variance 3), then **adapted** for an
operational, touch-first POS. Overrides of the generator's defaults are listed at the bottom.

## Product context
Standing-up, one-handed, dim cafes, cheap Android phones/tablets, low training, high stakes per tap.
Surfaces: Captain (phone) · Counter (tablet/PC) · Kitchen KDS (wall tablet) · Owner/Manager (phone).

## Style: Minimalism / Swiss, warm
Flat surfaces, 1px warm borders, almost no shadow, strict 4px grid, function over ornament. Light + dark.

## Tokens (semantic, never raw hex in components)
| Token | Light | Dark | Use |
|---|---|---|---|
| canvas | #F7F4EE | #16130F | app background |
| surface | #FFFFFF | #201C17 | cards, sheets |
| sunk | #EFEAE1 | #100E0B | inset areas, inputs |
| line | #DDD5C8 | #3A332A | borders |
| ink / ink-2 | #1E1A15 / #5B5348 | #F3EEE6 / #B5AA9A | text / secondary text |
| accent (+soft, strong, ink) | #A16207 | #E3A82B | turmeric: primary actions, "occupied" |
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
- Routes are lazy; deep-linkable; back button always works.

## Overrides of generator output (and why)
| Generator said | We use | Reason |
|---|---|---|
| "Funnel (3-step conversion)" landing pattern | app shells + task flows | this is a tool, not a landing page |
| Playfair Display SC / Karla (Google Fonts) | system stack | network cost, offline, no Gujarati glyphs |
| Primary red #DC2626 | turmeric #A16207 | red must mean danger/void |
| Light-only emphasis | light + dark, dark-aware | cafes are dim |

## Pre-delivery checklist
No emoji icons (lucide SVG) · cursor-pointer + pressed feedback · 4.5:1 text contrast (3:1 UI) · visible focus ·
reduced-motion · 375/768/1024 checked · status not by colour alone · errors near the cause, in plain language.
