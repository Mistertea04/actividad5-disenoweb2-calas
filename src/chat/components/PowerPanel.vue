<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { etiquetasPotencia } from '../composables/usePower.js';

const props = defineProps({
  potencia: { type: Object, required: true },
  deshabilitado: { type: Boolean, default: false },
});

const abierto = ref(false);
const boton = ref(null);
const panel = ref(null);

async function alternar() {
  if (abierto.value) return cerrar();
  abierto.value = true;
  await props.potencia.refrescar();
  boton.value?.querySelector('input, [data-foco]')?.focus();
  panel.value?.querySelector('input[type="range"]')?.focus();
}

function cerrar() {
  abierto.value = false;
}

watch(
  () => props.deshabilitado,
  (v) => {
    if (v) cerrar();
  }
);

function alClickDocumento(evento) {
  if (
    abierto.value &&
    !panel.value?.contains(evento.target) &&
    !boton.value?.contains(evento.target)
  )
    cerrar();
}

function alTeclado(evento) {
  if (evento.key === 'Escape' && abierto.value) {
    cerrar();
    boton.value?.focus();
  }
}

onMounted(() => {
  document.addEventListener('click', alClickDocumento);
  document.addEventListener('keydown', alTeclado);
});
onUnmounted(() => {
  document.removeEventListener('click', alClickDocumento);
  document.removeEventListener('keydown', alTeclado);
});
</script>

<template>
  <button
    ref="boton"
    id="powerButton"
    type="button"
    :disabled="deshabilitado"
    :data-riesgo="potencia.riesgo"
    :aria-expanded="abierto"
    aria-controls="powerPanel"
    :aria-label="'Ajustar potencia. ' + potencia.estado"
    :title="'Potencia ' + potencia.estado.toLowerCase()"
    @click="alternar"
  >
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <path d="M3 18a10 10 0 1 1 18 0M12 14l5-6" />
      <circle cx="12" cy="14" r="2" />
    </svg>
    <span id="powerDot"></span>
  </button>
  <section
    v-show="abierto"
    ref="panel"
    id="powerPanel"
    aria-label="Potencia del modelo"
    :hidden="!abierto"
    :data-riesgo="potencia.riesgo"
  >
    <div class="power-header">
      <label for="powerRange">Potencia</label>
      <button
        type="button"
        id="powerAuto"
        :disabled="deshabilitado"
        :aria-pressed="potencia.automatico"
        @click="potencia.activarAutomatico()"
      >
        Automático
      </button>
    </div>
    <p id="powerDevice">{{ potencia.dispositivo }}</p>
    <input
      id="powerRange"
      type="range"
      min="0"
      max="3"
      step="1"
      :value="potencia.nivel"
      :disabled="deshabilitado"
      :aria-valuetext="potencia.estado"
      aria-describedby="powerInfo"
      @input="potencia.fijar($event.target.value)"
    />
    <div id="powerLabels" aria-hidden="true">
      <span
        v-for="(etiqueta, i) in etiquetasPotencia"
        :key="etiqueta"
        :data-riesgo="potencia.riesgoPorNivel(i)"
        :class="{ elegido: i === potencia.nivel }"
      >
        {{ etiqueta }}
      </span>
    </div>
    <div id="powerInfo" aria-live="polite">
      <strong id="powerStatus">{{ potencia.estado }}</strong>
      <p id="powerAdvice">{{ potencia.consejo }}</p>
      <p id="powerSettings">{{ potencia.ajustes }}</p>
    </div>
    <small>Estimación para el siguiente mensaje. No mide la GPU ni garantiza estabilidad.</small>
  </section>
</template>
