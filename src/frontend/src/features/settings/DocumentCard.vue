<script setup lang="ts">
import { ref } from 'vue';
import { Eye, FileCheck2, Trash2, Upload } from 'lucide-vue-next';
import Btn from '../../shared/ui/Btn.vue';
import { errorMessage } from '../../shared/api/action.ts';
import { t } from '../../shared/i18n/index.ts';
import { toast } from '../../shared/lib/toast.ts';
import type { OutletDocument } from '../../shared/api/types.ts';
import { DOC_TYPES, MAX_DOC_BYTES, openDocument } from './documents.ts';

/** One certificate slot: upload (image or PDF up to 2 MB), view, replace, remove. */
const props = defineProps<{ kind: 'gst' | 'fssai'; doc?: OutletDocument; busy?: boolean; readonly?: boolean }>();
const emit = defineEmits<{ upload: [file: File]; remove: [] }>();
const input = ref<HTMLInputElement>();
function pick(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = '';
  if (!f) return;
  if (!DOC_TYPES.includes(f.type)) return void toast(t('doc.badType'), 'error');
  if (f.size > MAX_DOC_BYTES) return void toast(t('doc.tooBig'), 'error');
  emit('upload', f);
}
const view = () => openDocument(props.kind).catch((e) => toast(errorMessage(e), 'error'));
const size = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
</script>

<template>
  <div class="flex flex-wrap items-center gap-3 rounded-card border border-dashed border-line p-3">
    <FileCheck2 v-if="doc" class="size-6 shrink-0 text-ok" aria-hidden="true" /><Upload v-else class="size-6 shrink-0 text-ink-2" aria-hidden="true" />
    <p class="min-w-0 flex-1 text-sm">
      <template v-if="doc"><span class="block truncate font-medium">{{ doc.filename }}</span><span class="num text-ink-2">{{ size(doc.sizeBytes) }}</span></template>
      <span v-else class="text-ink-2">{{ t('doc.none') }}</span>
    </p>
    <div class="flex flex-wrap gap-2">
      <Btn v-if="doc" @click="view"><Eye class="size-5" aria-hidden="true" />{{ t('doc.view') }}</Btn>
      <template v-if="!readonly">
        <Btn :loading="busy" @click="input?.click()"><Upload class="size-5" aria-hidden="true" />{{ doc ? t('doc.replace') : t('doc.upload') }}</Btn>
        <Btn v-if="doc" variant="ghost" class="text-danger" :aria-label="t('common.remove')" @click="emit('remove')"><Trash2 class="size-5" aria-hidden="true" /></Btn>
      </template>
    </div>
    <input ref="input" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" class="hidden" @change="pick" />
  </div>
</template>
