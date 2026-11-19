import type { en } from './en.ts';
// First-pass translations; have a native speaker review before launch.
export const hi: Partial<Record<keyof typeof en, string>> = {
  'common.cancel': 'रद्द करें', 'common.save': 'सहेजें', 'common.back': 'वापस', 'common.done': 'हो गया', 'common.confirm': 'पुष्टि करें', 'common.search': 'खोजें',
  'nav.floor': 'टेबल', 'nav.counter': 'काउंटर', 'nav.kitchen': 'किचन', 'nav.today': 'आज', 'nav.more': 'और',
  'login.title': 'साइन इन', 'login.staff': 'स्टाफ कोड', 'login.pin': 'अपना पिन दर्ज करें', 'login.outlet': 'आउटलेट कोड',
  'floor.guests': 'कितने मेहमान?', 'floor.open': 'टेबल खोलें', 'floor.ready': 'तैयार', 'floor.mine': 'सभी टेबल',
  'status.vacant': 'खाली', 'status.occupied': 'भरा', 'status.bill_printed': 'बिल बना', 'status.cleaning': 'सफाई',
  'order.notSent': 'भेजा नहीं', 'order.sent': 'किचन को भेजा', 'order.send': 'किचन को भेजें', 'order.bill': 'बिल', 'order.jain': 'जैन टेबल',
  'order.empty': 'जोड़ने के लिए आइटम टैप करें', 'order.unavailable': 'उपलब्ध नहीं', 'order.note': 'किचन के लिए नोट',
  'bill.total': 'कुल', 'bill.subtotal': 'उप-योग', 'bill.balance': 'बकाया', 'bill.generate': 'बिल बनाएं',
  'pay.cash': 'नकद', 'pay.upi': 'UPI', 'pay.card': 'कार्ड', 'pay.change': 'वापस देना', 'pay.settled': 'पूरा भुगतान', 'pay.next': 'टेबल पर वापस',
  'kds.empty': 'कोई टिकट नहीं', 'kds.start': 'शुरू', 'kds.ready': 'तैयार', 'kds.served': 'परोसा', 'today.title': 'आज',
};
