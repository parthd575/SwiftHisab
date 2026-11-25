import { nextTick, onBeforeUnmount, ref, watch } from 'vue';

// Background scroll lock shared by every open dialog. Pure CSS (`overflow: hidden`, `:has()`) is not enough: iOS Safari
// and older browsers still scroll the page behind a modal, so the body is pinned with `position: fixed` and the scroll
// position is restored on release. A counter keeps nested or overlapping sheets from unlocking each other.
let locks = 0;
let savedY = 0;
function lockScroll() {
  if (locks++ > 0) return;
  savedY = window.scrollY;
  const s = document.body.style;
  s.position = 'fixed'; s.top = `-${savedY}px`; s.left = '0'; s.right = '0'; s.width = '100%'; s.overflow = 'hidden';
}
function unlockScroll() {
  if (locks === 0 || --locks > 0) return;
  const s = document.body.style;
  s.position = s.top = s.left = s.right = s.width = s.overflow = '';
  window.scrollTo(0, savedY);
}

/** Drives a native <dialog> from an `open` flag: focus trap, Esc and inert background come from the platform. `opened` runs once it is showing. */
export function useDialog(open: () => boolean, opened?: () => void) {
  const el = ref<HTMLDialogElement>();
  let locked = false;
  const release = () => { if (locked) { locked = false; unlockScroll(); } };
  watch(open, async (o) => {
    if (o && !el.value?.open) el.value?.showModal();
    if (o && !locked) { locked = true; lockScroll(); }
    if (!o && el.value?.open) el.value.close();
    if (!o) release();
    if (o && opened) { await nextTick(); opened(); }
  }, { flush: 'post' });
  onBeforeUnmount(release);
  return el;
}
