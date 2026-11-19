<script setup lang="ts">
import { ref } from 'vue';
import { ImagePlus, Trash2 } from 'lucide-vue-next';
import Btn from '../../shared/ui/Btn.vue';
import { toLogoDataUrl } from '../../shared/lib/image.ts';
import { errorMessage } from '../../shared/api/action.ts';
import { t } from '../../shared/i18n/index.ts';
import { toast } from '../../shared/lib/toast.ts';

defineProps<{ logo: string | null; busy?: boolean }>();
const emit = defineEmits<{ change: [dataUrl: string]; remove: [] }>();
const input = ref<HTMLInputElement>();
async function pick(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = '';
  if (!f) return;
  try { emit('change', await toLogoDataUrl(f)); } catch (err) { toast(err instanceof Error ? err.message : errorMessage(err), 'error'); }
}
</script>

<template>
  <div class="flex items-center gap-4">
    <div class="grid size-24 shrink-0 place-items-center overflow-hidden rounded-card border border-dashed border-line bg-sunk">
      <img v-if="logo" :src="logo" alt="Logo preview" class="max-h-full max-w-full object-contain" /><ImagePlus v-else class="size-8 text-ink-2" aria-hidden="true" />
    </div>
    <div class="space-y-2">
      <p class="text-sm text-ink-2">{{ t('set.logoHint') }}</p>
      <div class="flex flex-wrap gap-2">
        <Btn :loading="busy" @click="input?.click()"><ImagePlus class="size-5" aria-hidden="true" />{{ logo ? t('set.replace') : t('set.upload') }}</Btn>
        <Btn v-if="logo" variant="ghost" class="text-danger" @click="emit('remove')"><Trash2 class="size-5" aria-hidden="true" />{{ t('common.remove') }}</Btn>
      </div>
      <input ref="input" type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="pick" />
    </div>
  </div>
</template>
