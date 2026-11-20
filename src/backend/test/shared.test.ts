import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocate, formatQty, isDecimalUnit, validQty, computeInvoice, financialYear, formatInvoiceNumber, uuidv7, roundDiv } from '@pos/shared';

const line = (id: string, unit: number, qty = 1, rate = 500) => ({ id, name: id, qty, unitPricePaise: unit, gstRateBps: rate, hsnSac: '9963' });

test('allocate distributes exactly with largest remainder', () => {
  assert.deepEqual(allocate(100, [1, 1, 1]), [34, 33, 33]);
  assert.equal(allocate(7, [5, 3, 2]).reduce((a, b) => a + b, 0), 7);
  assert.deepEqual(allocate(0, [1, 2]), [0, 0]);
});

test('tax-exclusive invoice: 5% GST split into equal CGST/SGST and rounded to rupee', () => {
  const r = computeInvoice({ lines: [line('a', 25000, 2), line('b', 15000), line('c', 34000)], pricesIncludeTax: false, taxMode: 'regular' });
  assert.equal(r.taxablePaise, 99000);
  assert.equal(r.cgstPaise, 2475);
  assert.equal(r.sgstPaise, 2475);
  assert.equal(r.roundOffPaise, 50);
  assert.equal(r.totalPaise, 104000);
  assert.equal(r.totalPaise % 100, 0);
});

test('tax-inclusive prices are stripped to a taxable base', () => {
  const r = computeInvoice({ lines: [line('a', 10500)], pricesIncludeTax: true, taxMode: 'regular' });
  assert.equal(r.taxablePaise, 10000);
  assert.equal(r.cgstPaise + r.sgstPaise, 500);
  assert.equal(r.totalPaise, 10500);
});

test('percent discount is allocated across lines before tax; invariants hold', () => {
  const r = computeInvoice({ lines: [line('a', 10001), line('b', 20003, 1, 1800)], pricesIncludeTax: false, taxMode: 'regular', discount: { type: 'percent', bps: 1000 } });
  assert.equal(r.lines.reduce((a, l) => a + l.discountPaise, 0), r.discountPaise);
  assert.equal(r.taxablePaise, r.grossPaise - r.discountPaise);
  assert.equal(r.slabs.length, 2);
  assert.equal(r.cgstPaise, r.sgstPaise);
});

test('discount cannot exceed the bill and service charge is taxed', () => {
  const big = computeInvoice({ lines: [line('a', 10000)], pricesIncludeTax: false, taxMode: 'regular', discount: { type: 'amount', paise: 999999 } });
  assert.equal(big.taxablePaise, 0);
  assert.equal(big.totalPaise, 0);
  const sc = computeInvoice({ lines: [line('a', 10000)], pricesIncludeTax: false, taxMode: 'regular', serviceChargeBps: 1000 });
  assert.equal(sc.serviceChargePaise, 1000);
  assert.equal(sc.taxablePaise, 11000);
  assert.equal(sc.cgstPaise + sc.sgstPaise, 550);
});

test('composition dealers charge no tax', () => {
  const r = computeInvoice({ lines: [line('a', 12345)], pricesIncludeTax: false, taxMode: 'composition' });
  assert.equal(r.cgstPaise + r.sgstPaise, 0);
  assert.equal(r.slabs[0]!.rateBps, 0);
});

test('property: totals always reconcile', () => {
  for (let n = 0; n < 300; n++) {
    const lines = Array.from({ length: 1 + (n % 5) }, (_, i) => line(`l${i}`, 100 + ((n * 7919 + i * 104729) % 90000), 1 + (n % 4), [0, 500, 1200, 1800][(n + i) % 4]));
    const r = computeInvoice({
      lines, pricesIncludeTax: n % 2 === 0, taxMode: 'regular', serviceChargeBps: n % 3 === 0 ? 1000 : 0,
      discount: n % 4 === 0 ? { type: 'percent', bps: (n * 37) % 5000 } : null,
    });
    assert.equal(r.taxablePaise + r.cgstPaise + r.sgstPaise + r.roundOffPaise, r.totalPaise);
    assert.equal(r.totalPaise % 100, 0);
    assert.equal(r.cgstPaise, r.sgstPaise);
    assert.equal(r.lines.reduce((a, l) => a + l.taxablePaise, 0), r.taxablePaise);
  }
});

test('invoice numbers obey GST Rule 46 and FY maths is Indian', () => {
  assert.equal(financialYear(new Date('2026-11-20T10:00:00Z')), '2627');
  assert.equal(financialYear(new Date('2027-03-31T20:00:00Z')), '2728'); // 1 Apr 01:30 IST => next FY
  assert.equal(financialYear(new Date('2027-03-31T10:00:00Z')), '2627');
  assert.equal(financialYear(new Date('2027-04-01T00:00:00Z')), '2728');
  assert.equal(formatInvoiceNumber('tax_invoice', 'A', '2627', 123), 'A2627-000123');
  assert.equal(formatInvoiceNumber('credit_note', 'ABC', '2627', 1), 'CABC2627-000001');
  assert.ok(formatInvoiceNumber('credit_note', 'ABC', '2627', 999999).length <= 16);
  assert.throws(() => formatInvoiceNumber('credit_note', 'ABC', '2627', 12345678));
});

test('uuidv7 is valid, version 7 and time-ordered', () => {
  const a = uuidv7(1_700_000_000_000), b = uuidv7(1_700_000_000_005);
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(a < b);
  assert.equal(roundDiv(5, 2), 3);
});

test('quantities: measured units take fractions, counted units do not, and a fractional line prices to a whole paisa', () => {
  assert.ok(isDecimalUnit('kg') && !isDecimalUnit('pc'));
  assert.ok(validQty('kg', 0.25) && validQty('pc', 3) && validQty('hr', 1.5));
  assert.ok(!validQty('pc', 1.5) && !validQty('kg', 0) && !validQty('kg', 0.3333) && !validQty('kg', -1));
  assert.equal(formatQty(0.25), '0.25'); assert.equal(formatQty(2), '2'); assert.equal(formatQty(1.5), '1.5');
  const c = computeInvoice({ lines: [{ id: 'r', name: 'Rice', qty: 0.333, unitPricePaise: 9000, gstRateBps: 500, hsnSac: '1006' }], pricesIncludeTax: false, taxMode: 'regular', roundOff: false });
  assert.equal(c.grossPaise, 2997);
  assert.ok(Number.isInteger(c.totalPaise));
});
