<script setup>
import { computed, useId } from 'vue';
import { Package } from 'lucide-vue-next';
const props = defineProps(['item']);
const id = useId();
const kind = computed(() => {
  const name = props.item.categoria + ' ' + props.item.nombre;
  if (/laptop|notebook/i.test(name)) return 'laptop';
  if (/monitor|pantalla/i.test(name)) return 'screen';
  if (/ssd|almacenamiento/i.test(name)) return 'disk';
  if (/teclado|keyboard/i.test(name)) return 'keyboard';
  return 'other';
});
</script>
<template>
  <i class="product-art" aria-hidden="true">
    <Package v-if="kind === 'other'" />
    <svg v-else viewBox="0 0 80 64" fill="none">
      <defs>
        <linearGradient :id="id" x2="1" y2=".7">
          <stop stop-color="#112a51" />
          <stop offset=".55" :stop-color="kind === 'screen' ? '#5c59de' : '#009ac6'" />
          <stop offset="1" stop-color="#101c42" />
        </linearGradient>
      </defs>
      <g v-if="kind === 'disk'" transform="rotate(-28 40 32)">
        <rect x="5" y="19" width="67" height="26" rx="3" fill="#24353e" />
        <path d="M72 21h5v14h-5zm0 16h5v6h-5" fill="#eab556" />
        <rect x="13" y="21" width="54" height="22" rx="2" fill="#11171b" />
        <path d="M18 26H43M18 30H33M18 38H39" stroke="#eee" stroke-width="2" />
        <path d="M44 38H60" stroke="#ee5448" stroke-width="3" />
        <circle cx="8" cy="32" r="2" fill="#e1d19e" />
      </g>
      <g v-else-if="kind === 'keyboard'" transform="rotate(-10 40 32)">
        <rect x="4" y="15" width="72" height="36" rx="4" fill="#142231" />
        <path
          v-for="n in 4"
          :key="n"
          :d="'M8 ' + (13 + n * 7) + 'H73'"
          stroke="#b3bdce"
          stroke-dasharray="5 2"
          stroke-width="5"
        />
        <path d="M26 46H54" stroke="#7789a4" stroke-width="3" />
      </g>
      <g v-else>
        <path v-if="kind === 'screen'" d="M36 45h8v9l13 4H23l13-4z" fill="#344055" />
        <g :transform="kind === 'laptop' ? 'translate(7 5) scale(.83 .96)' : ''">
          <rect x="4" y="5" width="72" height="44" rx="3" fill="#1a2331" />
          <rect x="7" y="8" width="66" height="37" :fill="'url(#' + id + ')'" />
          <path
            d="M7 43Q29 44 42 23T73 11Q58 16 54 30T27 45H7Z"
            :fill="kind === 'screen' ? '#b098ff' : '#79ecff'"
            opacity=".85"
          />
          <path d="M30 45Q47 41 55 28T73 21V45Z" fill="#142372" opacity=".75" />
        </g>
        <path v-if="kind === 'laptop'" d="M10 52H70L79 57H1Z" fill="#abb8ca" />
        <path v-if="kind === 'laptop'" d="M1 57H79L76 59H4Z" fill="#46546a" />
      </g>
    </svg>
  </i>
</template>
