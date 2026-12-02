<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';

const ring = ref<HTMLElement | null>(null);
let cleanup: (() => void) | undefined;

onMounted(() => {
  // Touch screens have no pointer to follow, and a trailing shape is motion nobody asked for under reduced motion.
  const wanted = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const start = () => {
    const el = ring.value!;
    let x = 0, y = 0, tx = 0, ty = 0, frame = 0, seen = false;
    const draw = () => {
      x += (tx - x) * 0.22; y += (ty - y) * 0.22;
      const settled = Math.abs(tx - x) < 0.1 && Math.abs(ty - y) < 0.1;
      if (settled) { x = tx; y = ty; }
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      frame = settled ? 0 : requestAnimationFrame(draw); // no work while the mouse rests
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX; ty = e.clientY;
      if (!seen) { x = tx; y = ty; seen = true; }
      const under = e.target as Element;
      el.classList.toggle('on', !under.closest('input:not([type="range"]), textarea, select'));
      el.classList.toggle('over', !!under.closest('a[href], button:not(:disabled), summary, label[for], input[type="range"]'));
      frame ||= requestAnimationFrame(draw);
    };
    const down = () => el.classList.add('down');
    const up = () => el.classList.remove('down');
    const leave = () => { el.classList.remove('on', 'down'); seen = false; };
    addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerdown', down);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(frame); leave();
      removeEventListener('pointermove', move); removeEventListener('pointerdown', down);
      removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  };
  let stop = wanted.matches ? start() : undefined;
  const change = () => { stop?.(); stop = wanted.matches ? start() : undefined; };
  wanted.addEventListener('change', change);
  cleanup = () => { wanted.removeEventListener('change', change); stop?.(); };
});
onBeforeUnmount(() => cleanup?.());
</script>

<template>
  <div ref="ring" class="cursor-ring" aria-hidden="true"><span /></div>
</template>
