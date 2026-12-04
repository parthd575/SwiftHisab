/** The three businesses on the hero counter. Every bill goes through the app's own GST engine, so the totals are real arithmetic. */
import { Banknote, Car, ChefHat, NotebookPen, Package, QrCode } from 'lucide-vue-next';
import { computeInvoice, type TaxLineInput } from '@pos/shared';

type Row = [name: string, qty: number, rupees: number, gstPercent: number, unit?: string];
const bill = (rows: Row[], pricesIncludeTax: boolean) => computeInvoice({
  lines: rows.map(([name, qty, rupees, gst], i): TaxLineInput => ({ id: String(i), name, qty, unitPricePaise: rupees * 100, gstRateBps: gst * 100, hsnSac: '9963' })),
  pricesIncludeTax, taxMode: 'regular',
});
const unitsOf = (rows: Row[]) => rows.map((r) => r[4] ?? '');

const cafe: Row[] = [['Paneer Tikka', 1, 260, 5], ['Butter Naan', 4, 55, 5], ['Masala Chaas', 2, 60, 5]];
const kirana: Row[] = [['Basmati Rice', 2.5, 90, 5, 'kg'], ['Toor Dal', 1, 160, 5, 'kg'], ['Parle-G 800g', 2, 75, 18]];
const garage: Row[] = [['General service', 1, 1500, 18], ['Engine oil 1L', 3, 550, 18], ['Oil filter', 1, 300, 18]];

/** `news` pops up beside the counter and should agree with the screenshot; an empty note shows the bill's total. Product screens live here and nowhere else. To update them, replace the files in public/shots (1440 x 900 and 780 x 1688, or larger at the same shape). */
export const trades = [
  { id: 'cafe', word: 'café', tab: 'Café', shop: 'Demo Café', place: 'Satellite, Ahmedabad', bill: bill(cafe, false), units: unitsOf(cafe),
    screen: '/shots/floor.jpg', phone: '/shots/phone-floor.jpg', alt: 'floor map with table status and running totals',
    news: [{ icon: ChefHat, title: 'KOT 42 is ready', note: 'Tandoor' }, { icon: QrCode, title: 'Paid by UPI', note: '' }] },
  { id: 'kirana', word: 'kirana', tab: 'Kirana', shop: 'Demo Kirana', place: 'Navrangpura, Ahmedabad', bill: bill(kirana, true), units: unitsOf(kirana),
    screen: '/shots/kirana-sell.jpg', phone: '/shots/phone-sell.jpg', alt: 'kirana sell screen with products and a bill in progress',
    news: [{ icon: Package, title: 'Handwash is low', note: 'Time to reorder' }, { icon: NotebookPen, title: 'Added to khata', note: '' }] },
  { id: 'garage', word: 'garage', tab: 'Garage', shop: 'Demo Garage', place: 'Sarkhej, Ahmedabad', bill: bill(garage, false), units: unitsOf(garage),
    screen: '/shots/garage-board.jpg', phone: '/shots/phone-jobs.jpg', alt: 'garage jobs arranged by stage',
    news: [{ icon: Car, title: 'Estimate approved', note: 'Tata Nexon' }, { icon: Banknote, title: 'Paid in cash', note: '' }] },
] as const;
