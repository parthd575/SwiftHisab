import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';

/**
 * Phone browsers hide and show their toolbar while the page scrolls. A `position: fixed; bottom: 0` bar is anchored to the layout
 * viewport, which can then be shorter than what is actually visible, so the bar floats above the real bottom with page content showing
 * under it (iOS Safari, notably iOS 26).
 *
 * Which viewport size Safari reports differs between versions (`clientHeight` grows with the visible area on some, not on others), so
 * nothing is inferred from it: the bar's own position is measured and compared with the visible bottom edge. Returns how far (px) the
 * bar must move down to sit on that edge; 0 whenever it already does.
 */
export function useNavAnchor(el: Ref<HTMLElement | null | undefined>) {
  const shift = ref(0);
  const vv = (typeof window === 'undefined' ? undefined : window.visualViewport) ?? undefined;
  let frame = 0;

  function update() {
    frame = 0;
    const nav = el.value;
    if (!vv || !nav) { set(0); return; }
    const visibleBottom = vv.offsetTop + vv.height;                         // in layout-viewport coordinates, like getBoundingClientRect
    const restingBottom = nav.getBoundingClientRect().bottom - shift.value;  // where the bar sits without our correction
    const gap = Math.round(visibleBottom - restingBottom);
    set(gap > 0 && gap < 400 ? gap : 0);                                     // never up (the keyboard case is the browser's), never absurd
  }
  function set(v: number) {
    if (v === shift.value) return;
    shift.value = v;
    document.documentElement.style.setProperty('--nav-shift', `${v}px`);    // bars that sit above the nav follow it
  }
  // Coalesce bursts (scroll fires every frame) into one measurement per frame.
  const schedule = () => { frame ||= requestAnimationFrame(update); };
  // iOS settles its toolbar after momentum scrolling ends, sometimes without a viewport event: check once more a moment later.
  let settle: ReturnType<typeof setTimeout> | undefined;
  const settleLater = () => { schedule(); clearTimeout(settle); settle = setTimeout(schedule, 350); };

  const events: [EventTarget | undefined, string][] = [[vv, 'resize'], [vv, 'scroll'], [window, 'scroll'], [window, 'scrollend'], [window, 'touchend'], [window, 'orientationchange']];
  watch(el, schedule, { flush: 'post' });   // the bar appears after sign-in, not necessarily with the app
  onMounted(() => { schedule(); for (const [t, e] of events) t?.addEventListener(e, settleLater, { passive: true }); });
  onBeforeUnmount(() => {
    for (const [t, e] of events) t?.removeEventListener(e, settleLater);
    cancelAnimationFrame(frame); clearTimeout(settle);
    document.documentElement.style.removeProperty('--nav-shift');
  });
  return shift;
}
