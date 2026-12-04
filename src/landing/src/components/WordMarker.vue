<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';

/**
 * Carries the headline's highlight from one word to the next. It is only drawn while moving: at rest the word has its own
 * background (`.marked.on`), so wrapping and resizing need no script. Forward it stretches; from the last word it bounces home.
 */
const props = defineProps<{ active: number }>();
const emit = defineEmits<{ rest: [index: number] }>();
const el = ref<HTMLElement | null>(null);
let run: Animation | undefined;
onBeforeUnmount(() => run?.cancel());

type Box = { l: number; t: number; r: number; b: number };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

watch(() => props.active, async (to, from) => {
  const sheet = el.value!;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { emit('rest', to); return; }
  const words = [...sheet.parentElement!.querySelectorAll<HTMLElement>('.marked')];
  const em = parseFloat(getComputedStyle(sheet).fontSize);
  const area = sheet.getBoundingClientRect();
  const box = (i: number): Box => { // the same box as .marked::before
    const w = words[i]!.getBoundingClientRect();
    return { l: w.left - area.left - 0.1 * em, t: w.top - area.top + 0.13 * em, r: w.right - area.left + 0.07 * em, b: w.bottom - area.top - 0.03 * em };
  };
  const cut = (x: Box, round = 0.16 * em) => `inset(${x.t}px ${area.width - x.r}px ${area.height - x.b}px ${x.l}px round ${round}px)`;
  const a = box(from), b = box(to), home = from === words.length - 1 && to === 0;
  const start = run ? getComputedStyle(sheet).clipPath : cut(a);
  const ms = home ? 1500 : 760;
  const hop = (i: number, at: number, by: number) => words[i]!.animate([{ top: 0 }, { top: `${by}em` }, { top: `${-by * 0.35}em` }, { top: 0 }], { duration: 420, delay: at * ms, easing: 'ease-out' });

  const frames: Keyframe[] = [{ clipPath: start, easing: 'cubic-bezier(.6,0,.3,1)' }];
  if (!home) {
    const right = b.l >= a.l, pull = 0.1 * em;
    frames.push(
      { offset: 0.42, easing: 'cubic-bezier(.4,0,.2,1)', clipPath: cut({ l: right ? mix(a.l, b.l, 0.22) : b.l - pull, r: right ? b.r + pull : mix(a.r, b.r, 0.22), t: mix(a.t, b.t, 0.6) + 0.13 * em, b: mix(a.b, b.b, 0.6) - 0.13 * em }, 0.3 * em) },
      { offset: 0.74, easing: 'ease-out', clipPath: cut({ l: b.l + (right ? pull : 0), r: b.r - (right ? 0 : pull), t: b.t - 0.07 * em, b: b.b + 0.05 * em }) },
    );
    hop(to, 0.36, -0.1);
  } else {
    const size = 0.3 * em; // ball radius
    const ball = (x: number, floor: number, squash = 0): Box => ({ l: x - size * (1 + squash), r: x + size * (1 + squash), t: floor - size * 2 * (1 - squash), b: floor });
    const mid = (x: Box) => (x.l + x.r) / 2;
    const k = box(1);
    const fly = (p: Box, q: Box, t0: number, t1: number, high: number) => {
      for (let i = 0; i <= 10; i++) {
        const s = i / 10, edge = i === 0 || i === 10;
        frames.push({ offset: mix(t0, t1, s), easing: 'linear', clipPath: cut(ball(mix(mid(p), mid(q), s), mix(p.b, q.b, s) - high * em * 4 * s * (1 - s), edge ? 0.3 : 0), size) });
      }
    };
    frames.push({ offset: 0.1, easing: 'ease-in', clipPath: cut({ l: a.l - 0.06 * em, r: a.r + 0.06 * em, t: a.t + 0.4 * em, b: a.b }, 0.25 * em) });
    fly(a, k, 0.22, 0.48, 1.15);
    fly(k, b, 0.5, 0.76, 0.95);
    frames.push({ offset: 0.87, easing: 'ease-in-out', clipPath: cut({ l: b.l - 0.12 * em, r: b.r + 0.12 * em, t: b.t + 0.16 * em, b: b.b + 0.03 * em }, 0.25 * em) },
      { offset: 0.94, easing: 'ease-out', clipPath: cut({ l: b.l + 0.04 * em, r: b.r - 0.04 * em, t: b.t - 0.07 * em, b: b.b }) });
    hop(1, 0.47, 0.08);
    hop(0, 0.76, 0.1);
  }
  frames.push({ clipPath: cut(b) });

  const mine = sheet.animate(frames, { duration: ms, fill: 'forwards' });
  run?.cancel();
  run = mine;
  emit('rest', -1);
  mine.onfinish = async () => { run = undefined; emit('rest', to); await nextTick(); mine.cancel(); };
}, { flush: 'post' });
</script>

<template><span ref="el" class="marker" aria-hidden="true" /></template>
