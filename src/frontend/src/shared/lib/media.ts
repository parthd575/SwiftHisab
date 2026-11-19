import { onBeforeUnmount, ref } from 'vue';

/** Reactive media query (e.g. useMedia('(min-width: 1024px)')). */
export function useMedia(query: string) {
  const mq = matchMedia(query), on = ref(mq.matches), set = () => { on.value = mq.matches; };
  mq.addEventListener('change', set); onBeforeUnmount(() => mq.removeEventListener('change', set));
  return on;
}
