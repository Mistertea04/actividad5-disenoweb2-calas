<script setup>
import { useId } from 'vue';
defineProps({ kind: Number });
const id = useId();
</script>
<template>
  <svg viewBox="0 0 110 100" class="art" aria-hidden="true" fill="none">
    <defs>
      <linearGradient :id="id" x1="0" y1="0" x2="0.9" y2="1">
        <stop stop-color="var(--shine)" />
        <stop offset="1" stop-color="var(--tone)" />
      </linearGradient>
      <g :id="id + 'box'">
        <path d="M0 20 37 2 74 20 37 39Z" fill="var(--shine)" />
        <path d="M0 20 37 39V80L0 60Z" :fill="'url(#' + id + ')'" />
        <path d="M37 39 74 20V60L37 80Z" fill="var(--tone)" />
        <path d="M0 20 37 39 74 20M37 39V80" stroke="white" opacity=".5" />
      </g>
    </defs>
    <g stroke="var(--tone)" opacity=".23" stroke-dasharray="3 3">
      <path d="M2 67 65 99M45 99 108 67M2 49 87 92M21 92 108 48" />
    </g>
    <path d="M8 69 55 45 103 69 55 94Z" fill="var(--tone)" opacity=".15" />
    <g v-if="kind === 0" transform="translate(18,7)">
      <use :href="'#' + id + 'box'" />
      <path d="M14 27 51 9 60 13 23 32V47L14 42Z" fill="white" opacity=".84" />
      <path d="m47 58 17-9v8l-17 9Z" fill="white" opacity=".9" />
      <path d="m50 59 11-6" stroke="var(--tone)" stroke-width="1.5" />
    </g>
    <g v-else-if="kind === 1">
      <use
        v-for="(xy, j) in [
          [14, 34],
          [56, 34],
          [35, 46],
          [35, 10],
        ]"
        :key="j"
        :href="'#' + id + 'box'"
        :transform="'translate(' + xy.join(' ') + ') scale(.54)'"
      />
    </g>
    <g v-else-if="kind === 2">
      <path d="M14 38Q14 31 22 29L76 14Q85 11 85 20V57L20 73Z" fill="var(--tone)" />
      <path d="M21 37 80 20 80 56 21 68Z" fill="#fff" />
      <path d="M26 39 86 24 86 64 28 70Z" fill="var(--shine)" />
      <path
        d="M15 35Q17 40 27 38L87 29Q95 28 95 36V73Q95 78 89 79L26 89Q15 90 15 81Z"
        :fill="'url(#' + id + ')'"
      />
      <path d="M15 35Q17 40 27 38L87 29" stroke="#fff" opacity=".65" />
      <path d="M98 44 76 47C64 49 65 68 76 67L98 64Z" fill="var(--tone)" />
      <path d="M98 42 76 45C64 47 65 66 76 65L98 62Z" fill="#f6f5ff" />
      <circle cx="78" cy="55" r="4" fill="var(--tone)" />
    </g>
    <g v-else>
      <use :href="'#' + id + 'box'" transform="translate(11 8) scale(.9)" />
      <path d="M24 32 57 16 66 20 32 37V50L24 46Z" fill="white" opacity=".8" />
      <path
        d="M69 44 Q74 35 79 44L99 77Q103 86 94 86H54Q45 86 49 77Z"
        fill="var(--tone)"
        stroke="#fff6e6"
        stroke-width="3"
      />
      <path d="M74 55V67M74 76V77" stroke="white" stroke-width="5" stroke-linecap="round" />
    </g>
    <path
      d="M9 13V21M5 17H13M96 12V22M91 17H101"
      stroke="var(--tone)"
      stroke-width="1.8"
      stroke-linecap="round"
      opacity=".65"
    />
  </svg>
</template>
