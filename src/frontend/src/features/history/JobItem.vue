<script setup lang="ts">
import { useRouter } from 'vue-router';
import Chip from '../../shared/ui/Chip.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import { metaOf } from '../garage/garage.ts';
import { BILL_STATUS, type JobRow } from './history.ts';
import { dateTime } from './format.ts';
import { t } from '../../shared/i18n/index.ts';

/** One job in a list. Closed jobs open the read-only job view; the live board keeps the editable job card. */
defineProps<{ j: JobRow; hideVehicle?: boolean }>();
const router = useRouter();
</script>

<template>
  <ListRow @open="router.push(`/history/jobs/${j.id}`)">
    <span class="min-w-0 flex-1">
      <span class="flex flex-wrap items-center gap-2">
        <span v-if="!hideVehicle" class="num font-semibold">{{ j.regNo }}</span><span class="num" :class="hideVehicle ? 'font-semibold' : 'text-sm text-ink-2'">#{{ j.jobNo }}</span>
        <Chip :tone="metaOf(j.status as never).tone">{{ t(metaOf(j.status as never).label) }}</Chip>
      </span>
      <span class="block truncate text-sm text-ink-2">{{ dateTime(j.createdAt) }}<template v-if="!hideVehicle"> · {{ [j.make, j.model].filter(Boolean).join(' ') }}</template><template v-if="j.ownerName && !hideVehicle"> · {{ j.ownerName }}</template><template v-if="j.odometerKm != null"> · {{ j.odometerKm.toLocaleString('en-IN') }} km</template></span>
      <span v-if="j.complaint" class="block truncate text-sm text-ink-2">{{ j.complaint }}</span>
    </span>
    <span class="flex flex-col items-end gap-1"><Money v-if="j.totalPaise !== null" :paise="j.totalPaise" class="text-lg font-bold" /><Chip :tone="BILL_STATUS[j.billStatus].tone">{{ t(BILL_STATUS[j.billStatus].label) }}</Chip></span>
  </ListRow>
</template>
