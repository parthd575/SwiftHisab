export interface DemoRequest { name: string; business: string; trade: string; city: string; note: string }

/** A click-to-chat link with the message typed in. With no number, WhatsApp asks which chat to send it to. */
export const whatsappLink = (number: string, text: string): string => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

export const messageFor = (r: DemoRequest): string =>
  [`Hello, I would like a SwiftHisab demo.`, `Name: ${r.name.trim()}`, `Business: ${r.business.trim()} (${r.trade})`, `City: ${r.city.trim()}`, r.note.trim() && `Note: ${r.note.trim()}`].filter(Boolean).join('\n');
