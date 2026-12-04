<script setup lang="ts">
/** What stands on the hero's counter. Each trade's things come up from below it and go back down when the trade changes. */
defineProps<{ trade: string; side: 'left' | 'right' }>();
const sweets = Array.from({ length: 36 }, (_, i) => ({
  x: 19 + (i % 6) * 13 + (Math.floor(i / 6) % 2) * 6, y: 209 - Math.floor(i / 6) * 12, fill: ['#E4572E', '#FFC22E', '#0E7A55', '#F3B7A4', '#C7362B'][(i * 3 + Math.floor(i / 6)) % 5],
}));
// grains spread evenly over the heap
const grains = Array.from({ length: 34 }, (_, i) => ({ x: 102 + Math.cos(i * 2.4) * Math.sqrt(i / 34) * 62, y: 80 + Math.sin(i * 2.4) * Math.sqrt(i / 34) * 22 + (Math.cos(i * 2.4) ** 2) * (i / 34) * 12 }));
const treads = Array.from({ length: 30 }, (_, i) => i * 12);
/** A wisp of steam, drawn upward from its own origin. [x, y, size, delay in seconds] */
const wisp = 'M0 0c-17-22 15-38 1-62s9-34 3-46';
const spout = [[191, 88, 0.95, 0], [198, 88, 0.8, -1.8]];
const cup = [[27, 14, 0.8, 0], [47, 14, 1, -1.2], [68, 14, 0.75, -2.4]];
const spokes = [0, 72, 144, 216, 288];
</script>

<template>
  <div class="goods" aria-hidden="true">
    <svg width="0" height="0" class="absolute"><defs>
      <linearGradient id="g-steel"><stop stop-color="#8FA39A" /><stop offset=".22" stop-color="#F4F8F5" /><stop offset=".5" stop-color="#B9C8C0" /><stop offset=".82" stop-color="#7E938A" /><stop offset="1" stop-color="#A9BAB2" /></linearGradient>
      <linearGradient id="g-tea" x2="0" y2="1"><stop stop-color="#D98B4A" /><stop offset="1" stop-color="#A6521F" /></linearGradient>
      <linearGradient id="g-glass"><stop stop-color="#fff" stop-opacity=".75" /><stop offset=".25" stop-color="#fff" stop-opacity=".15" /><stop offset=".8" stop-color="#fff" stop-opacity=".08" /><stop offset="1" stop-color="#fff" stop-opacity=".6" /></linearGradient>
      <linearGradient id="g-lid"><stop stop-color="#A92A1D" /><stop offset=".3" stop-color="#EA5A43" /><stop offset="1" stop-color="#96231A" /></linearGradient>
      <linearGradient id="g-jute"><stop stop-color="#B98A50" /><stop offset=".35" stop-color="#E6BF86" /><stop offset="1" stop-color="#A87840" /></linearGradient>
      <radialGradient id="g-dal" cx=".4" cy=".2" r=".9"><stop stop-color="#FFE07A" /><stop offset="1" stop-color="#E69A12" /></radialGradient>
      <radialGradient id="g-tyre" cx=".35" cy=".3" r=".8"><stop stop-color="#4B5A53" /><stop offset="1" stop-color="#111A16" /></radialGradient>
      <linearGradient id="g-red" x2="0" y2="1"><stop stop-color="#EF5B41" /><stop offset="1" stop-color="#B32B1C" /></linearGradient>
    </defs></svg>

    <template v-if="side === 'left'">
      <!-- chai kettle -->
      <svg viewBox="0 0 210 220" :class="{ on: trade === 'cafe' }">
        <g v-for="[x, y, s, d] in spout" :key="x" :transform="`translate(${x} ${y}) scale(${s})`"><path class="steam" :d="wisp" :style="{ animationDelay: `${d}s` }" /></g>
        <path d="M54 118C44 34 146 34 136 118" fill="none" stroke="#1B2C25" stroke-width="10" stroke-linecap="round" />
        <path d="M140 146c32-2 24-36 42-52l20 10c-16 18-12 70-58 88z" fill="url(#g-steel)" /><path d="M140 146c32-2 24-36 42-52l20 10" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" />
        <path d="M22 220c-12-48 6-88 38-100h70c32 12 50 52 38 100z" fill="url(#g-steel)" />
        <path d="M20 196h150" stroke="#5F746A" stroke-opacity=".5" stroke-width="2" /><ellipse cx="95" cy="120" rx="42" ry="10" fill="#DCE6E0" /><path d="M58 118c6-18 68-18 74 0z" fill="url(#g-steel)" /><circle cx="95" cy="99" r="8" fill="#1B2C25" />
      </svg>
      <!-- sweet jars -->
      <svg viewBox="0 0 210 220" :class="{ on: trade === 'kirana' }">
        <g><rect x="106" y="92" width="92" height="128" rx="16" fill="#FFF6DD" fill-opacity=".7" />
          <g v-for="n in 6" :key="n"><rect x="114" :y="222 - n * 18" width="36" height="14" rx="4" fill="#D99A4A" /><rect x="154" :y="222 - n * 18" width="36" height="14" rx="4" fill="#C98436" /></g>
          <rect x="106" y="92" width="92" height="128" rx="16" fill="url(#g-glass)" stroke="#fff" stroke-width="2.5" /><rect x="112" y="72" width="80" height="24" rx="7" fill="#0E7A55" /><rect x="112" y="72" width="80" height="8" rx="4" fill="#fff" fill-opacity=".25" /></g>
        <g><rect x="8" y="118" width="92" height="102" rx="18" fill="#FFF6DD" fill-opacity=".8" /><circle v-for="(s, i) in sweets" :key="i" :cx="s.x" :cy="s.y" r="7.4" :fill="s.fill" />
          <rect x="8" y="118" width="92" height="102" rx="18" fill="url(#g-glass)" stroke="#fff" stroke-width="2.5" /><rect x="14" y="98" width="80" height="24" rx="7" fill="url(#g-lid)" /></g>
      </svg>
      <!-- tyre -->
      <svg viewBox="0 0 210 220" :class="{ on: trade === 'garage' }">
        <circle cx="105" cy="122" r="97" fill="url(#g-tyre)" /><circle cx="105" cy="122" r="74" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="2" /><circle cx="105" cy="122" r="62" fill="#22312A" /><circle cx="105" cy="122" r="58" fill="none" stroke="url(#g-steel)" stroke-width="9" />
        <g class="spin"><rect v-for="a in treads" :key="a" x="101" y="24" width="8" height="13" rx="2" fill="#0A100D" :transform="`rotate(${a} 105 122)`" /><path v-for="a in spokes" :key="a" d="M96 122 90 66h30l-6 56z" fill="url(#g-steel)" :transform="`rotate(${a} 105 122)`" /></g>
        <circle cx="105" cy="122" r="19" fill="#DCE6E0" /><circle cx="105" cy="122" r="11" fill="#FFC22E" />
      </svg>
    </template>

    <template v-else>
      <!-- cutting chai -->
      <svg viewBox="0 0 210 220" :class="{ on: trade === 'cafe' }">
        <g v-for="[x, y, s] in [[106, 18, 1.02], [0, 0, 1.18]] as const" :key="x" :transform="`translate(${x} ${220 - 126 * s}) scale(${s})`">
          <path d="M8 24h78l-9 92q-1 8-9 8H26q-8 0-9-8z" fill="url(#g-tea)" /><ellipse cx="47" cy="24" rx="39" ry="7" fill="#EDB57C" />
          <path d="M4 2h86L78 118q-1 8-9 8H25q-8 0-9-8z" fill="url(#g-glass)" stroke="#fff" stroke-opacity=".9" stroke-width="2.5" />
          <path d="M28 62l4 56M41 62l1 56M54 62l-1 56M67 62l-4 56" stroke="#fff" stroke-opacity=".32" stroke-width="4" stroke-linecap="round" />
          <g v-for="[sx, sy, size, d] in cup" :key="sx" :transform="`translate(${sx} ${sy}) scale(${size})`"><path class="steam" :d="wisp" :style="{ animationDelay: `${d! - x / 150}s` }" /></g>
        </g>
      </svg>
      <!-- toor dal -->
      <svg viewBox="0 0 210 220" :class="{ on: trade === 'kirana' }">
        <path d="M24 98C40 34 150 26 180 98l-12 22H36z" fill="url(#g-dal)" /><g fill="#FFF0B0" fill-opacity=".8"><circle v-for="(g, i) in grains" :key="i" :cx="g.x" :cy="g.y" r="2.6" /></g>
        <path d="M22 108C-2 150 2 200 18 220h168c18-22 20-70-4-112z" fill="url(#g-jute)" /><path d="M14 96q88 24 176 0 8 14-4 22-84 22-168 0-12-8-4-22z" fill="#EBCB98" /><path d="M18 116q84 22 168 0" fill="none" stroke="#8F6433" stroke-opacity=".5" stroke-width="2" />
        <g class="tag"><path d="M104 122v16" stroke="#0B3327" stroke-width="2" /><rect x="58" y="138" width="92" height="50" rx="9" fill="#0B3327" /><text x="104" y="159" text-anchor="middle" fill="#F2F7F3" font-size="15" font-weight="600">Toor Dal</text><text x="104" y="178" text-anchor="middle" fill="#FFC22E" font-size="16" font-weight="700">₹160/kg</text></g>
      </svg>
      <!-- toolbox -->
      <svg viewBox="0 0 210 220" :class="{ on: trade === 'garage' }">
        <g transform="rotate(14 150 120)"><path d="M141 60h18v80h-18z" fill="url(#g-steel)" /><path d="M132 22q-14 34 18 44 32-10 18-44l-9 20h-18z" fill="url(#g-steel)" /></g>
        <g transform="rotate(-10 56 100)"><rect x="46" y="38" width="20" height="50" rx="8" fill="#FFC22E" /><rect x="52" y="86" width="8" height="50" fill="url(#g-steel)" /></g>
        <path d="M66 112V92q0-12 12-12h52q12 0 12 12v20" fill="none" stroke="#1B2C25" stroke-width="10" />
        <rect x="6" y="110" width="198" height="110" rx="14" fill="url(#g-red)" /><path d="M6 148h198" stroke="#7E1C11" stroke-width="3" /><rect x="6" y="110" width="198" height="10" rx="5" fill="#fff" fill-opacity=".22" /><rect v-for="x in [42, 146]" :key="x" :x="x" y="138" width="22" height="26" rx="4" fill="url(#g-steel)" />
      </svg>
    </template>
  </div>
</template>
