import { nextTick } from 'vue';
import { mergeSettings, uuidv7 } from '@pos/shared';
import { api, get } from '../api/client.ts';
import { outletKey, outletPath, queryClient } from '../api/query.ts';
import type { InvoiceFull, Kot, Menu, Outlet } from '../api/types.ts';
import { printState, type PrintableReport, type PrintJob } from './state.ts';

/** Show the slip, set the paper size, open the system print dialog, then clear. Works with any printer the device has installed (USB, Bluetooth, network). */
export async function runPrint(job: PrintJob, paper: number | string): Promise<void> {
  printState.job = job;
  await nextTick();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  let style = document.getElementById('print-page');
  if (!style) { style = document.createElement('style'); style.id = 'print-page'; document.head.append(style); }
  style.textContent = typeof paper === 'number' ? `@page { size: ${paper}mm auto; margin: 0; }` : `@page { size: ${paper}; margin: 12mm; }`;
  const clear = () => { removeEventListener('afterprint', clear); printState.job = null; };
  addEventListener('afterprint', clear);
  setTimeout(clear, 120_000); // some mobile browsers never fire afterprint
  window.print();
}

const outletRecord = () => queryClient.fetchQuery({ queryKey: outletKey(''), queryFn: () => get<Outlet>(outletPath('')), staleTime: 60_000 });

/** Print a report on A4: portrait normally, landscape when there are many columns. */
export const printReport = (report: PrintableReport) => runPrint({ kind: 'report', report }, report.columns.length > 6 ? 'A4 landscape' : 'A4');

/** Print a bill. The server counts the print: the first is the original, later ones come back watermarked as duplicates and are audited. */
export async function printBill(invoiceId: string, tableName?: string | null): Promise<void> {
  const [r, outlet] = await Promise.all([
    api<{ invoice: InvoiceFull; copyNumber: number; watermark: string | null }>('POST', outletPath(`/invoices/${invoiceId}/reprint`), { key: uuidv7() }),
    outletRecord(),
  ]);
  await runPrint({ kind: 'bill', invoice: r.invoice, outlet, tableName, copy: r.copyNumber, watermark: r.watermark }, mergeSettings(outlet.settings).print.paperMm);
}

export async function printKots(kots: Kot[], tableName?: string | null): Promise<void> {
  const outlet = await outletRecord();
  const stations = queryClient.getQueryData<Menu>(outletKey('menu', '/menu'))?.stations ?? [];
  await runPrint({ kind: 'kot', tableName, kots: kots.map((k) => ({ ...k, stationName: stations.find((s) => s.id === k.stationId)?.name })) }, mergeSettings(outlet.settings).print.paperMm);
}
