<script setup>
import { ref, computed, onUnmounted, watch } from 'vue';
import { Bot, X, Maximize2, Minimize2, MessageCircle } from 'lucide-vue-next';
import { analyze } from '../services/recomendaciones';
import { summary, order } from '../utils/inventory';
import { formatPrice } from '../utils/format';
import { movementContext } from '../utils/movements';
const props = defineProps(['items', 'moves']),
  emit = defineEmits(['busy']);
const frame = ref(null),
  chat = ref(false),
  mounted = ref(false),
  large = ref(false),
  bubble = ref(false),
  busy = ref(false),
  result = ref(null),
  error = ref('');
const positioned = ref(false);
const width = ref(innerWidth),
  height = ref(innerHeight),
  x = ref(innerWidth - 85),
  y = ref(innerHeight - 88);
let cache,
  drag,
  moved = false,
  version = 0;
function place(a, b) {
  positioned.value = true;
  x.value = Math.max(8, Math.min(width.value - 64, a));
  y.value = Math.max(8, Math.min(height.value - 64, b));
}
function resize() {
  if (innerWidth < 100 || innerHeight < 100) return;
  width.value = innerWidth;
  height.value = innerHeight;
  if (positioned.value) place(x.value, y.value);
}
addEventListener('resize', resize);
onUnmounted(() => {
  removeEventListener('resize', resize);
  delete window.datosInventario;
});
function down(e) {
  const rect = e.currentTarget.getBoundingClientRect();
  x.value = rect.left;
  y.value = rect.top;
  moved = false;
  drag = [e.clientX - x.value, e.clientY - y.value];
  e.currentTarget.setPointerCapture(e.pointerId);
}
function motion(e) {
  if (!drag) return;
  const a = e.clientX - drag[0],
    b = e.clientY - drag[1];
  if (Math.hypot(a - x.value, b - y.value) > 4) moved = true;
  if (moved) place(a, b);
}
function toggle() {
  chat.value = !chat.value;
  mounted.value = true;
  bubble.value = false;
}
const position = computed(() => {
  const w = Math.min(width.value - 20, 370);
  const above = y.value > height.value / 2;
  return {
    width: w + 'px',
    left: Math.max(10, Math.min(width.value - w - 10, x.value + 28 - w / 2)) + 'px',
    [above ? 'bottom' : 'top']: (above ? height.value - y.value + 9 : y.value + 65) + 'px',
    maxHeight: (above ? y.value - 20 : height.value - y.value - 76) + 'px',
  };
});
// Limita el contexto según la potencia y prioriza los productos mencionados.
window.datosInventario = (text, ctx) => {
  const history = movementContext(text, props.moves, props.items);
  if (history) return history;
  const { need, ...totals } = summary(props.items);
  // Filtrar saldos antes de la inferencia evita que un modelo pequeño confunda estados.
  if (/agotad|sin (stock|existencias)|stock cero/i.test(text)) {
    const agotados = props.items.filter((p) => p.stock === 0);
    return {
      hecho: agotados.length
        ? 'Productos agotados: ' +
          agotados
            .slice(0, Math.max(4, Math.floor(ctx / 90)))
            .map((p) => p.nombre)
            .join(', ') +
          '. Stock actual cero.'
        : 'No hay productos agotados.',
      total: agotados.length,
    };
  }
  const words = text
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length >= 3);
  const score = (p) =>
    words.filter((w) => (p.nombre + ' ' + p.marca + ' ' + p.categoria).toLowerCase().includes(w))
      .length;
  const rows = [...props.items]
    .sort((a, b) => score(b) - score(a) || a.stock - b.stock)
    .slice(0, Math.max(4, Math.floor(ctx / 180)));
  return {
    productos: props.items.length,
    unidades: totals.units,
    valor: totals.value,
    agotados: totals.out,
    presupuesto: totals.budget,
    filas: rows.map(({ id, ...p }) => ({ ...p, comprar: order(p) })),
  };
};
watch(
  () => props.items,
  () => {
    version++;
    cache = null;
    bubble.value = false;
    result.value = null;
  },
  { deep: true }
);
async function run(e, pdf) {
  if (busy.value) return;
  const rect = e.currentTarget.getBoundingClientRect();
  place((e.clientX || rect.left + rect.width / 2) - 28, rect.bottom + 10);
  chat.value = false;
  bubble.value = true;
  busy.value = true;
  error.value = '';
  result.value = null;
  emit('busy', true);
  const snapshot = version,
    items = JSON.parse(JSON.stringify(props.items));
  try {
    const profile = frame.value?.contentWindow?.perfilInventario?.();
    const key = JSON.stringify(profile || localStorage.getItem('modeloActual'));
    const data = pdf && cache?.key === key ? cache.data : await analyze(items, profile);
    if (snapshot !== version) {
      error.value = 'El inventario cambió. Vuelve a solicitar el análisis.';
      bubble.value = true;
      return;
    }
    if (data.model) cache = { key, data };
    else cache = null;
    result.value = data;
    if (pdf) {
      const { report } = await import('../services/report');
      report(items, data);
    }
  } catch {
    error.value = 'No se pudo completar la operación. Vuelve a intentarlo.';
  } finally {
    busy.value = false;
    emit('busy', false);
  }
}
defineExpose({ run });
</script>
<template>
  <button
    class="bot"
    aria-label="Asistente de inventario"
    title="Abrir chat · Arrastra para mover"
    :style="positioned ? { left: x + 'px', top: y + 'px' } : { right: '24px', bottom: '24px' }"
    @pointerdown="down"
    @pointermove="motion"
    @pointerup="drag = null"
    @lostpointercapture="drag = null"
    @click="
      (e) => {
        if (!moved || !e.detail) toggle();
      }
    "
  >
    <Bot />
  </button>
  <aside v-if="bubble" class="bubble" :style="position" aria-live="polite">
    <header>
      <Bot /><b>Asistente de compras</b
      ><button aria-label="Cerrar sugerencias" @click="bubble = false"><X /></button>
    </header>
    <p v-if="busy" class="typing">Analizando existencias <span>•••</span></p>
    <p v-if="error">{{ error }}</p>
    <template v-if="result">
      <strong>{{ result.stats.count }} unidades · {{ formatPrice(result.stats.budget) }}</strong>
      <p v-if="!result.rows.length">No hace falta reponer productos.</p>
      <p v-for="p in result.rows" :key="p.id">
        <b>{{ p.nombre }} · +{{ p.cantidad }}</b
        ><small>{{ p.ia ? 'IA' : 'Regla' }} · {{ p.explicacion }}</small>
      </p>
      <p>{{ result.note }}</p>
      <small>{{ result.model }} {{ result.notice }}</small></template
    >
    <button class="primary" @click="toggle"><MessageCircle />Consultar en el chat</button>
  </aside>
  <section v-if="mounted" v-show="chat" class="chat" :class="{ large }">
    <header>
      <Bot /><b>Nexo · Asistente local</b
      ><button @click="large = !large" aria-label="Cambiar tamaño">
        <Minimize2 v-if="large" /><Maximize2 v-else /></button
      ><button aria-label="Cerrar chat" @click="toggle"><X /></button>
    </header>
    <iframe ref="frame" src="/chat.html" title="Chat con Ollama" allow="microphone"></iframe>
  </section>
</template>
