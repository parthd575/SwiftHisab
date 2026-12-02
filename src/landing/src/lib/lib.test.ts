import { describe, expect, it } from 'vitest';
import { append, firstBroken } from './chain.ts';
import { billFor } from './bill.ts';
import { fuzzy } from './search.ts';
import { messageFor, whatsappLink } from './message.ts';

describe('demo audit chain', () => {
  it('holds when untouched and points at an edited entry', async () => {
    let chain = await append([], 'Bill opened');
    chain = await append(chain, 'Discount ₹50 approved');
    chain = await append(chain, 'Bill printed');
    expect(await firstBroken(chain)).toBe(-1);
    const edited = chain.map((e, i) => (i === 1 ? { ...e, text: 'Discount ₹500 approved' } : e));
    expect(await firstBroken(edited)).toBe(1);
  });
});

describe('demo bill', () => {
  it('uses the shared GST engine', () => {
    const bill = billFor({ paneer: 1, coffee: 2 });
    expect(bill.cgstPaise).toBe(1350);
    expect(bill.totalPaise).toBe(56700);
  });
});

describe('demo search and request', () => {
  it('forgives skipped letters', () => {
    expect(fuzzy('pnr tka', 'Paneer Tikka')).toBe(true);
    expect(fuzzy('zzz', 'Paneer Tikka')).toBe(false);
  });
  it('puts the whole message into the WhatsApp link', () => {
    expect(whatsappLink('910000000000', 'Hi & bye\nline')).toBe('https://wa.me/910000000000?text=Hi%20%26%20bye%0Aline');
  });
  it('leaves an empty note out of the message', () => {
    expect(messageFor({ name: 'A', business: 'B', trade: 'Garage', city: 'C', note: ' ' })).not.toContain('Note');
  });
});
