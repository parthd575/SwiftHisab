import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

export const easeOut = [0.23, 1, 0.32, 1] as const;

/** False on the server and until mounted, so pre-rendered markup and the first client render agree. */
export function useReduced(): Ref<boolean> {
  const reduced = ref(false);
  let query: MediaQueryList | undefined;
  const sync = () => (reduced.value = query!.matches);
  onMounted(() => {
    query = matchMedia('(prefers-reduced-motion: reduce)');
    sync();
    query.addEventListener('change', sync);
  });
  onBeforeUnmount(() => query?.removeEventListener('change', sync));
  return reduced;
}

/** True while the element is on screen and the tab is visible: loops only run when someone can see them. */
export function useVisible(el: Ref<HTMLElement | null>): Ref<boolean> {
  const visible = ref(false);
  let observer: IntersectionObserver | undefined;
  let onScreen = false;
  const sync = () => (visible.value = onScreen && !document.hidden);
  onMounted(() => {
    observer = new IntersectionObserver(([entry]) => { onScreen = entry!.isIntersecting; sync(); }, { threshold: 0.15 });
    if (el.value) observer.observe(el.value);
    document.addEventListener('visibilitychange', sync);
  });
  onBeforeUnmount(() => { observer?.disconnect(); document.removeEventListener('visibilitychange', sync); });
  return visible;
}

/** Arrow-key movement for a tab list; returns the next index, or null for other keys. */
export function tabKey(e: KeyboardEvent, index: number, count: number, vertical = false): number | null {
  const next = e.key === (vertical ? 'ArrowDown' : 'ArrowRight') ? index + 1 : e.key === (vertical ? 'ArrowUp' : 'ArrowLeft') ? index - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : null;
  if (next === null) return null;
  e.preventDefault();
  const i = (next + count) % count;
  ((e.currentTarget as HTMLElement).parentElement?.children[i] as HTMLElement | undefined)?.focus();
  return i;
}
