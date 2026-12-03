/**
 * Each category gets its own key colour, like the department keys on a cash register: staff learn where things are by colour.
 * The colour follows the category's place in the menu, so it is the same on every device. Red is left out; it means stop.
 */
const HUES = [85, 250, 150, 320, 205, 50, 285, 115];
export const hueOf = (categories: { id: string }[], id: string | null | undefined): number | undefined => {
  const i = categories.findIndex((c) => c.id === id);
  return i < 0 ? undefined : HUES[i % HUES.length];
};
/** Colour for anything drawn in that department's colour (see `.dept` in app.css); without a category it is neutral grey. */
export const deptStyle = (hue: number | undefined) => (hue === undefined ? { '--c': 0.02 } : { '--h': hue });
