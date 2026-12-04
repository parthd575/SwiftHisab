<script setup lang="ts">
/** A green tick that pops in once: disc, drawn tick, one ripple and a burst of rays. Size it with a class. */
const rays = Array.from({ length: 10 }, (_, i) => ({ a: i * 36, c: ['var(--pay)', '#FFC22E', 'var(--accent)'][i % 3] }));
</script>

<template>
  <svg viewBox="0 0 120 120" class="paid-tick" aria-hidden="true">
    <g v-for="(r, i) in rays" :key="i" :transform="`rotate(${r.a} 60 60)`"><line class="ray" x1="60" y1="9" x2="60" y2="17" :stroke="r.c" stroke-width="5" stroke-linecap="round" :style="{ animationDelay: `${180 + (i % 2) * 40}ms` }" /></g>
    <circle class="ring" cx="60" cy="60" r="38" fill="none" stroke="var(--pay)" stroke-width="3" />
    <circle class="disc" cx="60" cy="60" r="38" fill="var(--pay)" />
    <ellipse class="disc" cx="60" cy="40" rx="25" ry="13" fill="#fff" opacity=".2" />
    <circle class="disc" cx="60" cy="60" r="37" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="2" />
    <path class="mark" d="M43 61 L55 73 L78 48" fill="none" stroke="var(--pay-ink)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" pathLength="1" />
  </svg>
</template>

<style scoped>
.paid-tick { overflow: visible; }
.disc, .ring, .ray, .mark { transform-box: view-box; transform-origin: 60px 60px; animation-fill-mode: both; animation-timing-function: cubic-bezier(.23, 1, .32, 1); }
.disc { animation: tick-pop .5s; }
.mark { stroke-dasharray: 1; animation: tick-draw .4s .22s; }
.ring { opacity: 0; animation: tick-ring .8s .1s; }
.ray { opacity: 0; transform-box: fill-box; transform-origin: center; animation: tick-ray .6s; }
@keyframes tick-pop { 0% { transform: scale(.3); opacity: 0; } 60% { transform: scale(1.1); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
@keyframes tick-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes tick-ring { 0% { transform: scale(1); opacity: .55; } 100% { transform: scale(1.5); opacity: 0; } }
@keyframes tick-ray { 0% { transform: translateY(8px) scaleY(.4); opacity: 0; } 30% { opacity: 1; } 100% { transform: translateY(-3px) scaleY(1); opacity: 0; } }
</style>
