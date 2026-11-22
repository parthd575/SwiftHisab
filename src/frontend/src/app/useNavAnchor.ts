import { onBeforeUnmount, onMounted, ref } from 'vue';

/**
 * Phone browsers hide and show their address bar while the page scrolls. For a moment the visible area is taller than the layout
 * viewport a `position: fixed; bottom: 0` bar is anchored to, so the bar floats above the real bottom with page content showing under it.
 * This returns how far (px) the bar has to move down to sit on the visible bottom edge; it is 0 whenever the two agree.
 */
export function useNavAnchor() {
  const shift = ref(0);
  const vv = typeof window === 'undefined' ? undefined : window.visualViewport;
  function update() {
    if (!vv) return;
    const gap = Math.round(vv.offsetTop + vv.height - document.documentElement.clientHeight);
    shift.value = gap > 0 && gap < 400 ? gap : 0;
    document.documentElement.style.setProperty('--nav-shift', `${shift.value}px`);   // bars that sit above the nav follow it
  }
  onMounted(() => { update(); vv?.addEventListener('resize', update); vv?.addEventListener('scroll', update); window.addEventListener('scroll', update, { passive: true }); });
  onBeforeUnmount(() => { vv?.removeEventListener('resize', update); vv?.removeEventListener('scroll', update); window.removeEventListener('scroll', update); });
  return shift;
}
