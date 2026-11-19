import type { en } from './en.ts';
// First-pass translations; have a native speaker review before launch.
export const gu: Partial<Record<keyof typeof en, string>> = {
  'common.cancel': 'રદ કરો', 'common.save': 'સાચવો', 'common.back': 'પાછા', 'common.done': 'થઈ ગયું', 'common.confirm': 'પુષ્ટિ કરો', 'common.search': 'શોધો',
  'nav.floor': 'ટેબલ', 'nav.counter': 'કાઉન્ટર', 'nav.kitchen': 'રસોડું', 'nav.today': 'આજે', 'nav.more': 'વધુ',
  'login.title': 'સાઇન ઇન', 'login.staff': 'સ્ટાફ કોડ', 'login.pin': 'તમારો પિન દાખલ કરો', 'login.outlet': 'આઉટલેટ કોડ',
  'floor.guests': 'કેટલા મહેમાન?', 'floor.open': 'ટેબલ ખોલો', 'floor.ready': 'તૈયાર', 'floor.mine': 'બધા ટેબલ',
  'status.vacant': 'ખાલી', 'status.occupied': 'ભરેલું', 'status.bill_printed': 'બિલ થયું', 'status.cleaning': 'સફાઈ',
  'order.notSent': 'મોકલ્યું નથી', 'order.sent': 'રસોડામાં મોકલ્યું', 'order.send': 'રસોડામાં મોકલો', 'order.bill': 'બિલ', 'order.jain': 'જૈન ટેબલ',
  'order.empty': 'ઉમેરવા આઈટમ પર ટેપ કરો', 'order.unavailable': 'ઉપલબ્ધ નથી', 'order.note': 'રસોડા માટે નોંધ',
  'bill.total': 'કુલ', 'bill.subtotal': 'પેટા કુલ', 'bill.balance': 'બાકી રકમ', 'bill.generate': 'બિલ બનાવો',
  'pay.cash': 'રોકડ', 'pay.upi': 'UPI', 'pay.card': 'કાર્ડ', 'pay.change': 'પરત આપવાના', 'pay.settled': 'સંપૂર્ણ ચુકવણી', 'pay.next': 'ટેબલ પર પાછા',
  'kds.empty': 'કોઈ ટિકિટ નથી', 'kds.start': 'શરૂ', 'kds.ready': 'તૈયાર', 'kds.served': 'પીરસ્યું', 'today.title': 'આજે',
};
