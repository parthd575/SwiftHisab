<script setup lang="ts">
import { computed } from 'vue';
import { formatMoney, type PrintSettings } from '@pos/shared';
import type { InvoiceFull, Outlet } from '../api/types.ts';
import { slipStyle } from './slip.ts';

/** The customer bill. Used for real printing and for the live preview in Settings, so what you configure is what prints. */
const props = defineProps<{ invoice: InvoiceFull; outlet: Pick<Outlet, 'name' | 'logo' | 'phone' | 'address'>; print: PrintSettings; tableName?: string | null; copy?: number; watermark?: string | null }>();
const money = (p: number) => formatMoney(p);
const title = computed(() => ({ tax_invoice: 'TAX INVOICE', bill_of_supply: 'BILL OF SUPPLY', credit_note: 'CREDIT NOTE' })[props.invoice.documentType]);
// Narrow paper: the number columns are only as wide as this bill's longest number (plus a little for the ₹), so item names keep the rest.
const widest = (texts: string[], least: number) => Math.max(least, ...texts.map((x) => x.length + 1));
const cols = computed(() => (props.print.paperMm === 58
  ? `minmax(0,1fr) ${widest(props.invoice.lines.map((l) => String(l.qty)), 3)}ch ${widest(props.invoice.lines.map((l) => money(l.grossPaise)), 4)}ch`
  : 'minmax(0,1fr) 6ch 9ch'));
const when = computed(() => new Date(props.invoice.issuedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }));
const phone = computed(() => props.invoice.seller.phone ?? props.outlet.phone);
const taxLines = computed(() => props.invoice.taxBreakup.slabs.filter((s) => s.rateBps > 0));
</script>

<template>
  <div class="slip" :style="slipStyle(print)">
    <div class="text-center">
      <img v-if="print.showLogo && outlet.logo" :src="outlet.logo" alt="" class="logo mx-auto mb-1 max-h-16 max-w-full object-contain" />
      <p class="text-[1.15em] font-bold uppercase">{{ invoice.seller.name }}</p>
      <p v-if="invoice.seller.address">{{ invoice.seller.address }}</p>
      <p v-if="print.showPhone && phone">Ph: {{ phone }}</p>
      <p v-if="print.showGstin && invoice.seller.gstin">GSTIN: {{ invoice.seller.gstin }}</p>
      <p v-if="print.showFssai && invoice.seller.fssaiNumber">FSSAI: {{ invoice.seller.fssaiNumber }}</p>
      <p v-if="print.header" class="mt-1">{{ print.header }}</p>
    </div>
    <hr class="my-1 border-t border-dashed border-black" />
    <p class="text-center font-bold">{{ title }}</p>
    <div class="flex justify-between"><span>No: {{ invoice.number }}</span><span v-if="tableName">Table: {{ tableName }}</span></div>
    <p>{{ when }}</p>
    <p v-if="invoice.customer.name || invoice.customer.phone">Cust: {{ [invoice.customer.name, invoice.customer.phone].filter(Boolean).join(' · ') }}</p>
    <p v-if="invoice.customer.gstin">Cust GSTIN: {{ invoice.customer.gstin }}</p>
    <hr class="my-1 border-t border-dashed border-black" />
    <div class="grid gap-x-2 font-bold" :style="{ gridTemplateColumns: cols }"><span>Item</span><span class="text-right">Qty</span><span class="text-right">Amt</span></div>
    <template v-for="(l, i) in invoice.lines" :key="i">
      <div class="grid gap-x-2" :style="{ gridTemplateColumns: cols }"><span class="min-w-0 break-words">{{ l.name }}<template v-if="print.showHsn"> ({{ l.hsnSac }})</template></span><span class="text-right">{{ l.qty }}</span><span class="text-right">{{ money(l.grossPaise) }}</span></div>
      <p v-if="l.modifiers?.length" class="pl-2 text-[.9em]">{{ l.modifiers.map((m) => m.name).join(', ') }}</p>
    </template>
    <hr class="my-1 border-t border-dashed border-black" />
    <div class="flex justify-between"><span>Subtotal</span><span>{{ money(invoice.grossPaise) }}</span></div>
    <div v-if="invoice.discountPaise" class="flex justify-between"><span>Discount</span><span>-{{ money(invoice.discountPaise) }}</span></div>
    <div v-if="invoice.serviceChargePaise" class="flex justify-between"><span>Service charge</span><span>{{ money(invoice.serviceChargePaise) }}</span></div>
    <template v-if="print.showTaxBreakup"><template v-for="s in taxLines" :key="s.rateBps">
      <div class="flex justify-between"><span>CGST {{ s.rateBps / 200 }}%</span><span>{{ money(s.cgstPaise) }}</span></div>
      <div class="flex justify-between"><span>SGST {{ s.rateBps / 200 }}%</span><span>{{ money(s.sgstPaise) }}</span></div>
    </template></template>
    <div v-else-if="invoice.cgstPaise + invoice.sgstPaise" class="flex justify-between"><span>GST</span><span>{{ money(invoice.cgstPaise + invoice.sgstPaise) }}</span></div>
    <div v-if="invoice.roundOffPaise" class="flex justify-between"><span>Round off</span><span>{{ money(invoice.roundOffPaise) }}</span></div>
    <div class="mt-1 flex justify-between border-y border-black py-0.5 text-[1.2em] font-bold"><span>TOTAL</span><span>{{ money(invoice.totalPaise) }}</span></div>
    <p v-if="print.footer" class="mt-2 text-center">{{ print.footer }}</p>
    <p v-if="watermark" class="mt-1 text-center font-bold">*** {{ watermark }}{{ copy && copy > 1 ? ` (copy ${copy})` : '' }} ***</p>
  </div>
</template>
