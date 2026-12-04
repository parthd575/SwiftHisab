<script setup lang="ts">
import { ref, watch } from 'vue';
import { Printer, X } from 'lucide-vue-next';
import Btn from '../../shared/ui/Btn.vue';
import Money from '../../shared/ui/Money.vue';
import PaidTick from '../../shared/ui/PaidTick.vue';
import { errorMessage } from '../../shared/api/action.ts';
import { printBill } from '../../shared/print/print.ts';
import { toast } from '../../shared/lib/toast.ts';
import { t } from '../../shared/i18n/index.ts';
import { lastPaid } from '../billing/collect.ts';

/** What the last customer paid, and the change to hand back. `compact` is one row for phones; otherwise it fills the empty bill with a big tick. */
const props = defineProps<{ compact?: boolean }>();
// The strip hides itself after 8 seconds. Where it is not on screen (wide screens hide it), its timer must not close the big slip.
const strip = ref<HTMLElement | null>(null);
watch(lastPaid, (paid, _, onCleanup) => {
  if (!props.compact || !paid) return;
  const timer = setTimeout(() => { if (strip.value?.offsetParent) lastPaid.value = null; }, 8000);
  onCleanup(() => clearTimeout(timer));
}, { immediate: true });
const printing = ref(false);
async function print() {
  const id = lastPaid.value?.invoiceId; if (!id) return;
  printing.value = true;
  try { await printBill(id); } catch (e) { toast(errorMessage(e), 'error'); } finally { printing.value = false; }
}
</script>

<template>
  <template v-if="lastPaid">
    <section v-if="compact" ref="strip" :key="`c${lastPaid.number}`" class="strip flex items-center gap-3 rounded-card bg-pay p-2.5 pl-3 text-pay-ink" role="status">
      <PaidTick class="inverse size-14 shrink-0" />
      <p class="min-w-0 flex-1 leading-tight"><span class="font-semibold">{{ lastPaid.changePaise ? t('pay.change') : t('pay.settled') }}</span><br><Money :paise="lastPaid.changePaise || lastPaid.totalPaise" class="font-display text-3xl font-bold leading-none" /></p>
      <Btn v-if="lastPaid.invoiceId" class="!border-transparent !px-3" :loading="printing" :aria-label="t('print.bill')" @click="print"><Printer v-if="!printing" class="size-5" aria-hidden="true" /><span class="max-sm:hidden">{{ t('print.bill') }}</span></Btn>
      <Btn variant="ghost" class="!px-3 !text-pay-ink hover:!bg-black/15" :aria-label="t('common.close')" @click="lastPaid = null"><X class="size-5" aria-hidden="true" /></Btn>
    </section>
    <section v-else :key="lastPaid.number" class="my-auto w-full text-center" role="status">
      <PaidTick class="mx-auto size-32" />
      <div class="slip-up">
        <p class="text-lg font-semibold leading-tight text-ok">{{ t('pay.settled') }}<span v-if="lastPaid.number" class="num ml-2 text-sm font-normal text-ink-2">{{ lastPaid.number }}</span></p>
        <p class="font-display text-4xl font-bold leading-tight tracking-tight"><Money :paise="lastPaid.totalPaise" /></p>
        <p v-if="lastPaid.changePaise" class="mt-2 rounded-ctl bg-[#FFC22E] px-3 pb-1.5 pt-1 text-[#1C1400]"><span class="text-sm font-semibold">{{ t('pay.change') }}</span><br><Money :paise="lastPaid.changePaise" class="font-display text-5xl font-bold leading-none" /></p>
      </div>
      <Btn v-if="lastPaid.invoiceId" lg class="slip-up mt-3 w-full" style="animation-delay: .45s" :loading="printing" @click="print"><Printer v-if="!printing" class="size-5" aria-hidden="true" />{{ t('print.bill') }}</Btn>
      <Btn variant="ghost" class="slip-up mt-1 w-full" style="animation-delay: .5s" @click="lastPaid = null"><X class="size-5" aria-hidden="true" />{{ t('common.close') }}</Btn>
    </section>
  </template>
</template>

<style scoped>
/* The strip is solid green, and pulses once as the money lands. Its tick swaps colours to stand out on it. */
.strip { --strip-green: var(--pay); animation: strip-in .4s cubic-bezier(.23, 1, .32, 1), strip-pulse 1s .15s ease-out; }
.inverse { --pay: var(--pay-ink); }
.inverse :deep(.mark) { stroke: var(--strip-green); }
@keyframes strip-in { from { transform: scale(.94); opacity: 0; } }
@keyframes strip-pulse { from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--pay) 60%, transparent); } to { box-shadow: 0 0 0 16px transparent; } }
/* The text rises in just after the tick lands. */
.slip-up { animation: slip-up .45s .3s cubic-bezier(.23, 1, .32, 1) both; }
@keyframes slip-up { from { transform: translateY(10px); opacity: 0; } to { transform: none; opacity: 1; } }
</style>
