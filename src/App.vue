<script setup>
import { computed, ref, onUnmounted } from 'vue';
import { Boxes, House, Package, Plus, ArrowLeftRight, FileDown, Sparkles } from 'lucide-vue-next';
import Home from './components/Home.vue';
import ProductList from './components/ProductList.vue';
import ProductForm from './components/ProductForm.vue';
import Assistant from './components/Assistant.vue';
import { products, addProduct, updateProduct, removeProduct } from './composables/useProducts';
import { adjust } from './utils/inventory';

const routes = {
  inicio: ['Inicio', House],
  productos: ['Productos', Package],
  agregar: ['Agregar producto', Plus],
  movimientos: ['Movimientos', ArrowLeftRight],
};
const page = ref('inicio'),
  edit = ref(null),
  toast = ref(''),
  ai = ref(null),
  busy = ref(false);
const historyKey = 'nexo:movimientos';
const moves = ref(JSON.parse(localStorage.getItem(historyKey) || '[]'));
let timer;
function routeList() {
  location.hash = 'productos';
}
function openEdit(p) {
  location.hash = 'agregar/' + p.id;
}
function route() {
  const [name, id] = location.hash.slice(1).split('/');
  page.value = Object.hasOwn(routes, name) ? name : 'inicio';
  edit.value = page.value === 'agregar' ? products.value.find((p) => p.id === id) : null;
  window.scrollTo(0, 0);
}
route();
window.addEventListener('hashchange', route);
onUnmounted(() => {
  window.removeEventListener('hashchange', route);
  clearTimeout(timer);
});
const title = computed(() =>
  edit.value
    ? 'Editar producto'
    : page.value === 'inicio'
      ? 'Resumen del inventario'
      : routes[page.value][0]
);
function notify(text) {
  toast.value = text;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.value = ''), 3600);
}
function record(p, delta, type) {
  moves.value.unshift({
    date: new Date().toLocaleString('es-BO'),
    name: p.nombre,
    delta,
    type,
    stock: p.stock,
  });
  moves.value = moves.value.slice(0, 500);
  localStorage.setItem(historyKey, JSON.stringify(moves.value));
  notify(type + ' · ' + p.nombre);
}
function save(data) {
  const old = edit.value;
  const p = old ? updateProduct(old.id, data) : addProduct(data);
  record(p, p.stock - (old?.stock || 0), old ? 'Producto actualizado' : 'Producto agregado');
  location.hash = 'productos';
}
function remove(p) {
  if (confirm('¿Eliminar «' + p.nombre + '» del inventario?')) {
    removeProduct(p.id);
    record({ ...p, stock: 0 }, -p.stock, 'Producto eliminado');
  }
}
function move(p, delta) {
  try {
    const stock = adjust(p.stock, delta);
    record(updateProduct(p.id, { stock }), delta, delta > 0 ? 'Entrada' : 'Salida');
  } catch (e) {
    notify(e.message);
  }
}
</script>
<template>
  <nav>
    <div class="wrap">
      <a class="brand" href="#inicio"
        ><i><Boxes /></i>Nexo</a
      >
      <div class="tabs">
        <a
          v-for="([label, icon], key) in routes"
          :key="key"
          :class="{ active: page === key }"
          :href="'#' + key"
          ><component :is="icon" />{{ label }}</a
        >
      </div>
      <span class="local">Guardado local</span>
    </div>
  </nav>
  <main class="wrap">
    <div class="heading">
      <div>
        <small>INVENTARIO DE COMPUTACIÓN</small>
        <h1>{{ title }}</h1>
      </div>
      <div class="actions" v-if="['inicio', 'productos'].includes(page)">
        <button :disabled="busy" @click="ai.run($event, true)"><FileDown />Exportar PDF</button>
        <button class="primary" :disabled="busy" @click="ai.run($event, false)">
          <Sparkles />Sugerir compras
        </button>
      </div>
    </div>
    <Home v-if="page === 'inicio'" :items="products" />
    <ProductList
      v-else-if="page === 'productos'"
      :products="products"
      @edit="openEdit"
      @remove="remove"
      @move="move"
    />
    <article v-else-if="page === 'agregar'" class="form">
      <ProductForm :key="edit?.id" :product="edit" @save="save" @cancel="routeList" />
    </article>
    <article v-else>
      <header>
        <h2>Historial de existencias</h2>
        <small>Últimos 500 registros</small>
      </header>
      <p v-if="!moves.length" class="empty">
        Aquí aparecerán las altas, los cambios de stock y las bajas.
      </p>
      <div v-for="(m, i) in moves" :key="i" class="line">
        <div class="grow">
          <b>{{ m.name }}</b
          ><small>{{ m.date }} · {{ m.type }}</small>
        </div>
        <b>{{ m.delta > 0 ? '+' : '' }}{{ m.delta }}</b
        ><span>Saldo {{ m.stock }}</span>
      </div>
    </article>
  </main>
  <div class="toast" role="status" v-if="toast">{{ toast }}</div>
  <Assistant :moves="moves" ref="ai" :items="products" @busy="busy = $event" />
</template>
