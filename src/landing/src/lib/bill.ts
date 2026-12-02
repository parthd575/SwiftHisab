/** Demo bills run through the same GST engine the app and the API use, so every total on this page is real arithmetic. */
import { computeInvoice, formatMoney, type TaxLineInput } from '@pos/shared';

export { formatMoney };

export interface Dish { id: string; name: string; gu: string; hi: string; paise: number; station: 'Tandoor' | 'Drinks' | 'Kitchen' }

export const dishes: Dish[] = [
  { id: 'paneer', name: 'Paneer Tikka', gu: 'પનીર ટિક્કા', hi: 'पनीर टिक्का', paise: 26000, station: 'Tandoor' },
  { id: 'khichdi', name: 'Dal Khichdi', gu: 'દાળ ખીચડી', hi: 'दाल खिचड़ी', paise: 18000, station: 'Kitchen' },
  { id: 'corn', name: 'Crispy Corn', gu: 'ક્રિસ્પી કોર્ન', hi: 'क्रिस्पी कॉर्न', paise: 19000, station: 'Kitchen' },
  { id: 'coffee', name: 'Cold Coffee', gu: 'કોલ્ડ કોફી', hi: 'कोल्ड कॉफ़ी', paise: 14000, station: 'Drinks' },
  { id: 'chaas', name: 'Masala Chaas', gu: 'મસાલા છાશ', hi: 'मसाला छाछ', paise: 6000, station: 'Drinks' },
  { id: 'naan', name: 'Butter Naan', gu: 'બટર નાન', hi: 'बटर नान', paise: 5500, station: 'Tandoor' },
];

export const toLines = (qty: Record<string, number>): TaxLineInput[] =>
  dishes.filter((d) => qty[d.id]).map((d) => ({ id: d.id, name: d.name, qty: qty[d.id]!, unitPricePaise: d.paise, gstRateBps: 500, hsnSac: '9963' }));

export const billFor = (qty: Record<string, number>) => computeInvoice({ lines: toLines(qty), pricesIncludeTax: false, taxMode: 'regular' });
