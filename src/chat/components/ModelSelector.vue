<script setup>
defineProps({
  opciones: { type: Array, required: true },
  textoActual: { type: String, required: true },
  claseActual: { type: Object, required: true },
  tituloActual: { type: String, default: '' },
  deshabilitado: { type: Boolean, default: false },
});
const abierto = defineModel({ type: Boolean, default: false });
const emit = defineEmits(['seleccionar', 'borrar', 'anadir']);
</script>

<template>
  <div class="dropdown" :class="{ active: abierto }">
    <button
      id="modelDropdownBtn"
      class="dropdown-btn"
      :disabled="deshabilitado"
      @click.stop="abierto = !abierto"
    >
      <span id="currentModelDisplay" :class="claseActual" :title="tituloActual">
        {{ textoActual }}
      </span>
      <svg class="dropdown-arrow" width="10" height="6" viewBox="0 0 10 6">
        <path d="M1 1L5 5L9 1" stroke="currentColor" stroke-width="2" fill="none" />
      </svg>
    </button>
    <div class="dropdown-content">
      <div id="modelList">
        <div v-for="m in opciones" :key="m.nombre" class="fila-modelo">
          <button
            class="model-option"
            :class="{ active: m.activo, instalado: m.instalado, ausente: !m.instalado }"
            @click="emit('seleccionar', m.nombre)"
          >
            {{ m.nombre }}
          </button>
          <button
            v-if="m.instalado"
            class="papelera"
            :title="'Eliminar ' + m.nombre"
            :aria-label="'Eliminar ' + m.nombre"
            @click="emit('borrar', m.nombre)"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
            </svg>
          </button>
        </div>
      </div>
      <button id="addModelBtn" class="add-model-btn" @click.stop="emit('anadir')">
        <svg width="16" height="16" viewBox="0 0 16 16">
          <path d="M8 1V15M1 8H15" stroke="currentColor" stroke-width="2" />
        </svg>
        Añadir modelo
      </button>
    </div>
  </div>
</template>
