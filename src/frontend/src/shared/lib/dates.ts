/** Calendar-date helpers. Dates are 'YYYY-MM-DD' strings in the outlet's timezone, never JS Dates, so DST/UTC never shifts a day. */
export const localDate = (d: Date | number, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d);
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const short = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const shortDate = (iso: string) => short.format(new Date(`${iso}T00:00:00Z`));
export const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
