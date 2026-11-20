/** One rule for "is this running low", shared by the product list, the stock page and the sell screen chips. */
export function stockState(i: { trackStock?: boolean; stockQty: number; reorderLevel: number | null }): 'ok' | 'low' | 'out' {
  if (i.trackStock === false) return 'ok';
  if (i.stockQty <= 0) return 'out';
  return i.reorderLevel !== null && i.stockQty <= i.reorderLevel ? 'low' : 'ok';
}
