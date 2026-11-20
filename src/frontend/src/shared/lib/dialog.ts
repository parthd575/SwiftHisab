import { nextTick, ref, watch } from 'vue';

/** Drives a native <dialog> from an `open` flag: focus trap, Esc and inert background come from the platform. `opened` runs once it is showing. */
export function useDialog(open: () => boolean, opened?: () => void) {
  const el = ref<HTMLDialogElement>();
  watch(open, async (o) => {
    if (o && !el.value?.open) el.value?.showModal();
    if (!o && el.value?.open) el.value.close();
    if (o && opened) { await nextTick(); opened(); }
  }, { flush: 'post' });
  return el;
}
