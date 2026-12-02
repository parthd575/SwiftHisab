<script setup lang="ts">
import { m, useMotionTemplate, useMotionValue, useSpring, useTransform } from 'motion-v';
import { useReduced } from '../lib/motion.ts';

const props = withDefaults(defineProps<{ frameClass: string; max?: number }>(), { max: 8 });
const reduced = useReduced();

// Pointer position over the frame, 0 to 1 on each axis; the centre is flat and the side under the pointer comes toward the viewer.
const px = useMotionValue(0.5), py = useMotionValue(0.5), over = useMotionValue(0);
const spring = { stiffness: 170, damping: 20, mass: 0.6 };
const rotateX = useSpring(useTransform(py, (v) => (v - 0.5) * 2 * props.max), spring);
const rotateY = useSpring(useTransform(px, (v) => (0.5 - v) * 2 * props.max), spring);
const lift = useSpring(over, spring);
const scale = useTransform(lift, [0, 1], [1, 1.025]);
const y = useTransform(lift, [0, 1], [0, -8]);
const glareX = useTransform(px, (v) => `${v * 100}%`), glareY = useTransform(py, (v) => `${v * 100}%`);
const glare = useMotionTemplate`radial-gradient(28rem circle at ${glareX} ${glareY}, rgb(242 184 75 / .22), transparent 60%)`;

function move(e: PointerEvent) {
  // Mouse and pen only: a finger would tilt the picture while scrolling.
  if (e.pointerType === 'touch' || reduced.value) return;
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  px.set((e.clientX - box.left) / box.width);
  py.set((e.clientY - box.top) / box.height);
  over.set(1);
}
function rest() { px.set(0.5); py.set(0.5); over.set(0); }
</script>

<template>
  <!-- The outer box stays still and takes the pointer, so a tilting edge can never slip out from under it. -->
  <div @pointermove="move" @pointerleave="rest">
    <m.div class="relative will-change-transform" :class="frameClass" :style="{ rotateX, rotateY, scale, y, transformPerspective: 1100 }">
      <slot />
      <m.span class="pointer-events-none absolute inset-0" aria-hidden="true" :style="{ background: glare, opacity: lift }" />
    </m.div>
  </div>
</template>
