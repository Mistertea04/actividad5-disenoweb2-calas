<script setup>
import { ref, watch } from 'vue';

const props = defineProps({
  aviso: { type: Object, default: null },
});
const emit = defineEmits(['aceptar', 'cerrar']);

const dialogo = ref(null);

// El estado vive en el composable useAviso; aquí solo se sincroniza
// con el elemento <dialog> nativo (y su `esc`/cierre al pulsar fuera).
watch(
  () => props.aviso?.abierto,
  (abierto) => {
    const el = dialogo.value;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  },
  { immediate: true, flush: 'post' }
);
</script>

<template>
  <dialog
    v-if="aviso"
    ref="dialogo"
    class="aviso-modelo"
    :aria-label="aviso.titulo"
    @close="emit('cerrar')"
    @click.self="emit('cerrar')"
  >
    <h2 :class="{ instalado: aviso.exito }">{{ aviso.titulo }}</h2>
    <p>{{ aviso.mensaje }}</p>
    <code v-if="aviso.comando">{{ aviso.comando }}</code>
    <button v-if="aviso.cancelarTexto" type="button" @click="emit('cerrar')">
      {{ aviso.cancelarTexto }}
    </button>
    <button type="button" :class="{ 'confirmar-borrado': aviso.peligro }" @click="emit('aceptar')">
      {{ aviso.aceptarTexto }}
    </button>
  </dialog>
</template>
