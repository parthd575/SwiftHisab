<script setup lang="ts">
/** One device doing its job. At rest each drawing shows the job done; inside `.act` (DevicesSection.vue) it does it again. */
defineProps<{ kind: 'phone' | 'tablet' | 'computer' | 'printer' | 'camera' | 'upi' }>();
// looks like a code, scans as nothing; the three corner squares are drawn separately
const qr = ['....#.##.....', '....##..#....', '.....##......', '....#..##....', '#.##.#.#.##.#', '.##.#..##.#..', '#..#.##.#..##', '##.#..#..##.#', '.#..##.##.#.#', '....#.#..#.##', '....##.#.##..', '.....#.##..##', '....#.##.#.#.']
  .flatMap((line, y) => [...line].flatMap((c, x) => (c === '#' ? [{ x, y }] : [])));
const bars = [3, 1, 2, 1, 4, 1, 1, 3, 2, 1, 3, 1, 2].map((w, i, all) => ({ w: w * 1.5, x: all.slice(0, i).reduce((a, b) => a + b * 1.5 + 1.6, 0) }));
const keys = Array.from({ length: 27 }, (_, i) => ({ x: 41 + (i % 9) * 13.3, y: 127 + Math.floor(i / 9) * 8 }));
const pressed = [4, 12, 7, 19, 15, 23];
</script>

<template>
  <svg viewBox="0 0 200 160" class="dv" aria-hidden="true">
    <defs>
      <linearGradient id="d-body" x2=".6" y2="1"><stop stop-color="#4A5B53" /><stop offset=".4" stop-color="#14201B" /></linearGradient>
      <clipPath id="d-slot"><rect x="30" y="-10" width="140" height="112" /></clipPath>
    </defs>

    <g v-if="kind === 'phone'">
      <rect x="58" y="2" width="84" height="156" rx="16" fill="url(#d-body)" /><rect x="63" y="7" width="74" height="146" rx="12" fill="#F7F4EE" />
      <text x="71" y="25" font-size="12" font-weight="700">Table 7</text>
      <g v-for="(c, i) in ['#E4572E', '#FFC22E', '#0E7A55']" :key="c">
        <rect x="69" :y="33 + i * 28" width="62" height="24" rx="6" fill="#fff" />
        <rect x="69" :y="33 + i * 28" width="62" height="24" rx="6" fill="#FFE7A6" stroke="#C98A0B" class="dv-on" :style="{ '--s': `${i * 170}ms` }" />
        <circle cx="81" :cy="45 + i * 28" r="6.5" :fill="c" /><rect x="93" :y="42 + i * 28" :width="[30, 24, 27][i]" height="5" rx="2.5" fill="#5B5348" />
      </g>
      <rect x="69" y="121" width="62" height="24" rx="8" fill="#A16207" /><text x="100" y="137" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">Send</text>
      <circle class="dv-tap" cx="100" cy="45" r="13" fill="rgb(242 184 75 / .45)" stroke="#D9962B" stroke-width="2.5" />
    </g>

    <g v-else-if="kind === 'tablet'">
      <rect x="4" y="16" width="192" height="130" rx="16" fill="url(#d-body)" /><rect x="11" y="23" width="178" height="116" rx="10" fill="#F7F4EE" />
      <text x="20" y="41" font-size="12" font-weight="700">Kitchen</text>
      <g v-for="(c, i) in ['#FFC22E', '#8FB4F5', '#7CC79B']" :key="c" :class="i ? '' : 'dv-ticket'">
        <rect :x="19 + i * 56" y="49" width="50" height="80" rx="7" fill="#fff" /><path :d="`M${19 + i * 56} 67V56q0-7 7-7h36q7 0 7 7v11z`" :fill="c" />
        <rect v-for="(w, n) in [34, 26, 30]" :key="n" :x="27 + i * 56" :y="77 + n * 12" :width="w - i * 3" height="5" rx="2.5" fill="#8D8478" />
        <text :x="44 + i * 56" y="62.5" text-anchor="middle" font-size="11" font-weight="700">{{ 42 - i }}</text>
      </g>
    </g>

    <g v-else-if="kind === 'computer'">
      <rect x="24" y="0" width="152" height="106" rx="11" fill="url(#d-body)" /><rect x="30" y="6" width="140" height="94" rx="6" fill="#F7F4EE" /><path d="M88 106h24l4 12H84z" fill="#24352D" />
      <rect x="38" y="14" width="66" height="78" rx="5" fill="#EFEAE1" /><rect v-for="i in 6" :key="i" :x="43 + ((i - 1) % 2) * 29" :y="19 + Math.floor((i - 1) / 2) * 24" width="26" height="20" rx="4" :fill="i === 2 || i === 5 ? '#FFE7A6' : '#fff'" />
      <g v-for="i in 3" :key="`r${i}`" class="dv-on" :style="{ '--s': `${i * 190}ms` }"><rect x="112" :y="8 + i * 13" :width="[26, 20, 24][i - 1]" height="5" rx="2.5" fill="#5B5348" /><rect x="148" :y="8 + i * 13" width="14" height="5" rx="2.5" fill="#8D8478" /></g>
      <g class="dv-pop" style="transform-origin: 137px 78px"><rect x="110" y="66" width="54" height="24" rx="7" fill="#0E7A55" /><text x="137" y="82.5" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">₹567</text></g>
      <rect x="34" y="121" width="132" height="34" rx="8" fill="#DCE5DF" /><rect v-for="(k, i) in keys" :key="i" :x="k.x" :y="k.y" width="11" height="6" rx="2" fill="#fff" />
      <rect v-for="(k, i) in pressed" :key="`p${k}`" :x="keys[k]!.x" :y="keys[k]!.y" width="11" height="6" rx="2" fill="#E69A12" class="dv-key" :style="{ '--s': `${i * 130}ms` }" />
    </g>

    <g v-else-if="kind === 'printer'">
      <g clip-path="url(#d-slot)"><g class="dv-feed">
        <path d="M54 8l5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 2 2V112H54z" fill="#fff" />
        <text x="100" y="27" text-anchor="middle" font-size="12" font-weight="700" font-family="ui-monospace, Menlo, monospace">BILL 142</text>
        <path d="M62 35h76M62 75h76" stroke="#8D8478" stroke-dasharray="3 3" /><g v-for="i in 3" :key="i"><rect x="62" :y="32 + i * 10" :width="[40, 32, 36][i - 1]" height="4" rx="2" fill="#3B3F3C" /><rect x="122" :y="32 + i * 10" width="16" height="4" rx="2" fill="#3B3F3C" /></g>
        <text x="62" y="91" font-size="12" font-weight="700" font-family="ui-monospace, Menlo, monospace">₹567</text>
      </g></g>
      <rect x="28" y="96" width="144" height="60" rx="14" fill="url(#d-body)" /><rect x="42" y="101" width="116" height="6" rx="3" fill="#050A08" /><circle cx="48" cy="136" r="4" fill="#4ADE80" class="dv-led" /><rect x="132" y="129" width="26" height="13" rx="6.5" fill="#FFC22E" />
    </g>

    <g v-else-if="kind === 'camera'">
      <rect x="54" y="2" width="92" height="156" rx="16" fill="url(#d-body)" /><rect x="59" y="7" width="82" height="146" rx="12" fill="#D9472F" /><path d="M59 96h82v45q0 12-12 12H71q-12 0-12-12z" fill="#F6C544" />
      <rect x="70" y="36" width="60" height="50" rx="5" fill="#fff" /><rect v-for="b in bars" :key="b.x" :x="75.5 + b.x * 0.86" y="42" :width="b.w * 0.86" height="38" fill="#14201B" />
      <path d="M65 44V35q0-5 5-5h9M121 30h9q5 0 5 5v9M135 78v9q0 5-5 5h-9M79 92h-9q-5 0-5-5v-9" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" />
      <rect x="66" y="40" width="68" height="3.5" rx="1.75" fill="#FF3B2F" class="dv-scan" />
      <g class="dv-pop" style="transform-origin: 100px 124px"><rect x="66" y="111" width="68" height="27" rx="9" fill="#fff" /><circle cx="79" cy="124.5" r="7.5" fill="#0B7A3B" /><path d="M75.5 124.500l2.5 2.5 4.5-5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" /><text x="91" y="129" font-size="12" font-weight="700">Added</text></g>
    </g>

    <g v-else>
      <path d="M46 144h108l10 13H36z" fill="#24352D" /><rect x="50" y="2" width="100" height="144" rx="14" fill="#fff" /><path d="M50 34V16Q50 2 64 2h72q14 0 14 14v18z" fill="#0B3327" /><text x="100" y="23" text-anchor="middle" font-size="12" font-weight="700" fill="#FFC22E">Scan to pay</text>
      <g transform="translate(61 41)" fill="#14201B"><g shape-rendering="crispEdges"><rect v-for="m in qr" :key="`${m.x}-${m.y}`" :x="m.x * 6" :y="m.y * 6" width="6" height="6" /></g><g v-for="[x, y] in [[0, 0], [57, 0], [0, 57]]" :key="`${x}-${y}`"><rect :x="x! + 1.5" :y="y! + 1.5" width="18" height="18" rx="3" fill="#fff" stroke="#14201B" stroke-width="3" /><rect :x="x! + 6.5" :y="y! + 6.5" width="8" height="8" rx="1" /></g></g>
      <text x="100" y="138" text-anchor="middle" font-size="12" font-weight="700">₹567</text>
      <g class="dv-pop" style="transform-origin: 150px 112px"><circle cx="150" cy="112" r="25" fill="#0B7A3B" stroke="#fff" stroke-width="4" /><path d="M139 112.500l8 8 14-16" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" /></g>
    </g>
  </svg>
</template>
