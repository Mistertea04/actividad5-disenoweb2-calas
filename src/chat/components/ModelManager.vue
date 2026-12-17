<script setup>
import { computed, nextTick, ref, watch } from 'vue';

const props = defineProps({
  descargas: { type: Map, required: true },
});
const visible = defineModel('visible', { type: Boolean, default: false });
const emit = defineEmits(['descargar', 'cancelar', 'consultar']);

const abierto = ref(false);
const busqueda = ref('');
const activo = ref(-1);
const campo = ref(null);
const nombres = ref([]);
const origen = ref('Cargando catálogo…');
let actualizado = 0;

const resultados = computed(() =>
  nombres.value.filter((n) => n.toLowerCase().includes(busqueda.value.trim().toLowerCase()))
);
const estadoCatalogo = computed(() =>
  !nombres.value.length
    ? origen.value
    : resultados.value.length
      ? resultados.value.length + ' de ' + nombres.value.length + ' modelos · ' + origen.value
      : 'Sin coincidencias. Puedes añadir el nombre completo manualmente.'
);

async function cargar(url, remoto) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error();
    const datos = await r.json();
    if (!Array.isArray(datos) || !datos.length) throw new Error();
    nombres.value = [...new Set([...datos, ...nombres.value])].sort();
    if (remoto || origen.value !== 'Ollama') origen.value = remoto ? 'Ollama' : 'Copia local';
  } catch {
    if (remoto) actualizado = Date.now() - 3540000;
    if (!nombres.value.length) origen.value = 'Escribe el nombre del modelo manualmente.';
  }
}

function abrir() {
  if (Date.now() - actualizado >= 3600000) {
    actualizado = Date.now();
    if (!nombres.value.length) cargar('/catalogo.json', false);
    cargar('/api/catalogo', true);
  }
  abierto.value = true;
  activo.value = -1;
}

watch(visible, (v) => {
  if (v) {
    abrir();
    nextTick(() => campo.value?.focus());
  }
});

function elegir(n) {
  busqueda.value = n;
  campo.value?.focus();
  abierto.value = !n;
  activo.value = -1;
}

function instalar() {
  if (abierto.value && activo.value >= 0) return elegir(resultados.value[activo.value]);
  const nombre = busqueda.value.trim();
  if (!nombre) return;
  abierto.value = false;
  emit('descargar', nombre);
}

function mover(delta) {
  if (!abierto.value) abrir();
  const n = resultados.value.length;
  if (!n) return;
  activo.value = activo.value < 0 && delta < 0 ? n - 1 : (activo.value + delta + n) % n;
  nextTick(() =>
    document.getElementById('modelo-' + activo.value)?.scrollIntoView({ block: 'nearest' })
  );
}
</script>

<template>
  <div
    id="modelManager"
    class="modal"
    :style="{ display: visible ? 'block' : 'none' }"
    @click.self="visible = false"
    @keydown.esc="abierto ? (abierto = false) : (visible = false)"
  >
    <div
      class="modal-content"
      role="dialog"
      aria-label="Gestor de modelos"
      @click.self="abierto = false"
    >
      <div class="modal-header">
        <h2>Gestor de modelos</h2>
        <button class="close-btn" aria-label="Cerrar el gestor de modelos" @click="visible = false">
          ×
        </button>
      </div>
      <form class="add-model" @submit.prevent="instalar">
        <div class="model-search">
          <input
            ref="campo"
            v-model="busqueda"
            id="newModelInput"
            placeholder="Buscar modelo o escribir nombre:etiqueta"
            autocomplete="off"
            spellcheck="false"
            role="combobox"
            aria-label="Buscar modelo"
            aria-autocomplete="list"
            :aria-expanded="abierto"
            aria-controls="modelResults"
            :aria-activedescendant="activo >= 0 ? 'modelo-' + activo : null"
            @focus="abrir"
            @input="abrir"
            @click="abrir"
            @keydown.enter.prevent="instalar"
            @keydown.down.prevent="mover(1)"
            @keydown.up.prevent="mover(-1)"
          />
          <button
            v-show="busqueda"
            id="clearModel"
            type="button"
            aria-label="Borrar búsqueda"
            @click="elegir('')"
          >
            ×
          </button>
          <button
            id="toggleModels"
            type="button"
            aria-label="Mostrar u ocultar modelos"
            @click="abierto ? (abierto = false) : abrir()"
          >
            ⌄
          </button>
        </div>
        <button id="installModelBtn" :disabled="!busqueda.trim()" @click="activo = -1">
          Añadir modelo
        </button>
      </form>
      <div id="modelSuggestions" v-show="abierto">
        <div id="catalogStatus" role="status">{{ estadoCatalogo }}</div>
        <div id="modelResults" role="listbox" aria-label="Modelos de Ollama">
          <div
            v-for="(nombre, i) in resultados"
            :key="nombre"
            :id="'modelo-' + i"
            role="option"
            :aria-selected="i === activo"
            @click="elegir(nombre)"
          >
            {{ nombre }}
          </div>
        </div>
      </div>
      <div id="pullProgress">
        <div
          v-for="[clave, t] in descargas"
          :key="clave"
          class="model-progress"
          :data-model="t.nombre"
        >
          <div class="progress-header">
            <span class="model-name">{{ t.nombre }}</span>
            <button
              class="cancel-download"
              aria-label="Cancelar descarga"
              :disabled="t.cancelando || !t.iniciada"
              @click="emit('cancelar', t)"
            >
              ×
            </button>
          </div>
          <div class="progress-bar-container">
            <div
              class="progress-bar"
              :class="{ indeterminate: t.porcentaje == null }"
              :style="{ width: t.porcentaje == null ? '' : t.porcentaje + '%' }"
            ></div>
          </div>
          <div class="progress-stats">
            <span class="progress-text">{{ t.estado }}</span>
            <span class="progress-percentage">{{
              t.porcentaje == null ? t.tiempo : t.porcentaje + '%'
            }}</span>
          </div>
          <button
            class="check-install"
            :disabled="t.consultando || t.cancelando"
            @click="emit('consultar', t)"
          >
            Comprobar ahora
          </button>
        </div>
      </div>
      <p v-if="descargas.size" class="ayuda-descarga">
        La instalación se ejecuta en el servidor de Ollama. Puedes cerrar el gestor.
      </p>
    </div>
  </div>
</template>
