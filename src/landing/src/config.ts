/** Everything the owner of the site has to fill in before launch lives here. */
export const contact = {
  /** Sales WhatsApp number with country code. Until it is set, WhatsApp asks the visitor to pick a chat, so requests do not reach you. */
  whatsapp: (import.meta.env.VITE_CONTACT_WHATSAPP ?? '').replace(/\D/g, ''),
};

export const appUrl: string = import.meta.env.VITE_APP_URL ?? (import.meta.env.DEV ? 'http://localhost:5173/login' : 'https://swifthisab.pages.dev/login');
