/** All amounts are integer paise. Rates are basis points (500 = 5%). */

export interface TaxLineInput {
  id: string;
  name: string;
  qty: number;
  /** Unit price including modifier deltas. */
  unitPricePaise: number;
  gstRateBps: number;
  hsnSac: string;
}

export type DiscountInput = { type: 'percent'; bps: number } | { type: 'amount'; paise: number };

export interface ComputeInput {
  lines: TaxLineInput[];
  pricesIncludeTax: boolean;
  /** 'composition' dealers issue a bill of supply with no tax shown. */
  taxMode: 'regular' | 'composition';
  discount?: DiscountInput | null;
  serviceChargeBps?: number;
  /** Round the payable total to the nearest rupee (default). Off keeps exact paise. */
  roundOff?: boolean;
}

export interface ComputedLine {
  id: string;
  name: string;
  qty: number;
  unitPricePaise: number;
  hsnSac: string;
  gstRateBps: number;
  grossPaise: number;
  discountPaise: number;
  serviceChargePaise: number;
  taxablePaise: number;
}

export interface TaxSlab {
  rateBps: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
}

export interface ComputedInvoice {
  lines: ComputedLine[];
  grossPaise: number;
  discountPaise: number;
  serviceChargePaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  slabs: TaxSlab[];
  roundOffPaise: number;
  totalPaise: number;
}

/** Round-half-up integer division for non-negative operands. */
export function roundDiv(a: number, b: number): number {
  return Math.floor((2 * a + b) / (2 * b));
}

/** Largest-remainder allocation: parts always sum exactly to `total`. */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total === 0 || sum === 0) return weights.map(() => 0);
  const base = weights.map((w) => Math.floor((total * w) / sum));
  let left = total - base.reduce((a, b) => a + b, 0);
  const order = weights
    .map((w, i) => ({ i, rem: (total * w) % sum }))
    .sort((x, y) => y.rem - x.rem || x.i - y.i);
  for (const { i } of order) {
    if (left <= 0) break;
    base[i]! += 1;
    left -= 1;
  }
  return base;
}

export function computeInvoice(input: ComputeInput): ComputedInvoice {
  const composition = input.taxMode === 'composition';
  const rateOf = (l: TaxLineInput) => (composition ? 0 : l.gstRateBps);

  // qty can be fractional (0.25 kg): a line is always a whole number of paise.
  const grossLines = input.lines.map((l) => Math.round(l.unitPricePaise * l.qty));
  // Taxable base per line before discount (strip embedded tax when prices are tax-inclusive).
  const bases = input.lines.map((l, i) => {
    const gross = grossLines[i]!;
    return input.pricesIncludeTax && rateOf(l) > 0 ? roundDiv(gross * 10000, 10000 + rateOf(l)) : gross;
  });
  const baseSum = bases.reduce((a, b) => a + b, 0);

  let discount = 0;
  if (input.discount) {
    discount =
      input.discount.type === 'percent' ? roundDiv(baseSum * input.discount.bps, 10000) : input.discount.paise;
    discount = Math.min(Math.max(discount, 0), baseSum);
  }
  const discounts = allocate(discount, bases);
  const afterDiscount = bases.map((b, i) => b - discounts[i]!);
  const afterSum = afterDiscount.reduce((a, b) => a + b, 0);

  const sc = input.serviceChargeBps ? roundDiv(afterSum * input.serviceChargeBps, 10000) : 0;
  const scs = allocate(sc, afterDiscount);

  const lines: ComputedLine[] = input.lines.map((l, i) => ({
    id: l.id,
    name: l.name,
    qty: l.qty,
    unitPricePaise: l.unitPricePaise,
    hsnSac: l.hsnSac,
    gstRateBps: rateOf(l),
    grossPaise: grossLines[i]!,
    discountPaise: discounts[i]!,
    serviceChargePaise: scs[i]!,
    taxablePaise: afterDiscount[i]! + scs[i]!,
  }));

  const byRate = new Map<number, number>();
  for (const l of lines) byRate.set(l.gstRateBps, (byRate.get(l.gstRateBps) ?? 0) + l.taxablePaise);
  const slabs: TaxSlab[] = [...byRate.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rateBps, taxablePaise]) => {
      // CGST and SGST are always equal halves of the slab tax.
      const half = roundDiv(taxablePaise * rateBps, 20000);
      return { rateBps, taxablePaise, cgstPaise: half, sgstPaise: half };
    });

  const taxable = lines.reduce((a, l) => a + l.taxablePaise, 0);
  const cgst = slabs.reduce((a, s) => a + s.cgstPaise, 0);
  const sgst = slabs.reduce((a, s) => a + s.sgstPaise, 0);
  const preRound = taxable + cgst + sgst;
  const total = input.roundOff === false ? preRound : roundDiv(preRound, 100) * 100;

  return {
    lines,
    grossPaise: bases.reduce((a, b) => a + b, 0),
    discountPaise: discount,
    serviceChargePaise: sc,
    taxablePaise: taxable,
    cgstPaise: cgst,
    sgstPaise: sgst,
    slabs,
    roundOffPaise: total - preRound,
    totalPaise: total,
  };
}

/** Active (non-voided) order lines as tax-engine input; modifier deltas are part of the unit price. */
export function orderLines(items: { id: string; name: string; qty: number; unitPricePaise: number; modifierTotalPaise: number; gstRateBps: number; hsnSac: string; status: string }[]): TaxLineInput[] {
  return items.filter((i) => i.status !== 'voided').map((i) => ({
    id: i.id, name: i.name, qty: i.qty, unitPricePaise: i.unitPricePaise + i.modifierTotalPaise, gstRateBps: i.gstRateBps, hsnSac: i.hsnSac,
  }));
}
