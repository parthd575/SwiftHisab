/** Forgiving match: every typed letter appears in order, so "pnr tka" finds Paneer Tikka. */
export function fuzzy(query: string, text: string): boolean {
  const t = text.toLowerCase();
  let at = 0;
  for (const ch of query.toLowerCase().replace(/\s/g, '')) {
    at = t.indexOf(ch, at) + 1;
    if (!at) return false;
  }
  return true;
}
