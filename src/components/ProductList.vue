<script setup>
import { ref, computed } from 'vue';
import { ArrowLeftRight, Pencil, Trash2, Plus, Search } from 'lucide-vue-next';
import { formatPrice } from '../utils/format';
import { order } from '../utils/inventory';
import ProductArt from './ProductArt.vue';
const props = defineProps(['products', 'filter']);
const filters = {
  disponibles: 'En stock',
  bajo: 'Stock bajo',
  agotados: 'Agotado',
  reponer: 'Por reponer',
};
const emit = defineEmits(['edit', 'remove', 'move']);
const term = ref(''),
  category = ref(''),
  state = ref(filters[props.filter] || ''),
  selected = ref(null),
  dialog = ref(null),
  units = ref(1),
  sign = ref(1);
const status = (p) => (!p.stock ? 'Agotado' : p.stock <= p.stockMinimo ? 'Stock bajo' : 'En stock');
const rows = computed(() =>
  props.products.filter(
    (p) =>
      (!category.value || category.value === p.categoria) &&
      (!state.value ||
        (state.value === 'Por reponer' ? order(p) > 0 : status(p) === state.value)) &&
      [p.nombre, p.categoria, p.marca]
        .join(' ')
        .toLowerCase()
        .includes(term.value.trim().toLowerCase())
  )
);
function routeAll() {
  if (props.filter) location.hash = 'productos';
}
function start(p) {
  selected.value = p;
  units.value = order(p) || 1;
  sign.value = 1;
  dialog.value.showModal();
}
function apply() {
  emit('move', selected.value, sign.value * units.value);
  dialog.value.close();
}
</script>
<template>
  <article class="catalog">
    <div class="filters">
      <label
        ><Search /><input
          type="search"
          v-model="term"
          aria-label="Buscar"
          placeholder="Buscar producto o marca"
      /></label>
      <select v-model="category" aria-label="Categoría">
        <option value="">Todas las categorías</option>
        <option v-for="c in new Set(products.map((p) => p.categoria))" :key="c">{{ c }}</option>
      </select>
      <select v-model="state" aria-label="Estado">
        <option value="">Todos los estados</option>
        <option>En stock</option>
        <option>Stock bajo</option>
        <option>Agotado</option>
        <option>Por reponer</option>
      </select>
      <a class="primary" href="#agregar"><Plus />Agregar producto</a>
    </div>
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th>Producto</th>
            <th>Categoría</th>
            <th>Precio</th>
            <th>Existencias</th>
            <th>Comprar</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in rows" :key="p.id">
            <td>
              <div class="product">
                <ProductArt :item="p" />
                <div>
                  <b>{{ p.nombre }}</b
                  ><small>{{ p.marca }}</small>
                </div>
              </div>
            </td>
            <td data-label="Categoría">{{ p.categoria }}</td>
            <td data-label="Precio">{{ formatPrice(p.precio) }}</td>
            <td data-label="Existencias">
              {{ p.stock }}
              <span class="tag" :class="{ red: !p.stock, green: p.stock > p.stockMinimo }">{{
                status(p)
              }}</span
              ><small>Mín. {{ p.stockMinimo }} · Obj. {{ p.stockObjetivo }}</small>
            </td>
            <td data-label="Comprar">{{ order(p) }} uds.</td>
            <td>
              <div class="actions">
                <button title="Registrar movimiento" @click="start(p)"><ArrowLeftRight /></button
                ><button title="Editar" @click="emit('edit', p)"><Pencil /></button
                ><button title="Eliminar" @click="emit('remove', p)"><Trash2 /></button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="empty" v-if="!rows.length">No hay productos para mostrar.</p>
    <div class="matches">
      <small>{{ rows.length }} de {{ products.length }} productos</small
      ><button
        v-if="term || state || category"
        @click="
          term = '';
          state = '';
          category = '';
          routeAll();
        "
      >
        Limpiar filtros
      </button>
    </div>
  </article>
  <dialog ref="dialog">
    <form v-if="selected" @submit.prevent="apply">
      <h2>{{ selected.nombre }}</h2>
      <p>Disponibles · {{ selected.stock }}</p>
      <select v-model="sign" aria-label="Movimiento">
        <option :value="1">Entrada</option>
        <option :value="-1">Salida</option>
      </select>
      <label
        >Unidades
        <input
          type="number"
          required
          min="1"
          :max="sign < 0 ? selected.stock : undefined"
          step="1"
          v-model.number="units"
      /></label>
      <p>Saldo previsto · {{ selected.stock + sign * units }}</p>
      <div class="actions">
        <button type="button" @click="dialog.close()">Cancelar</button
        ><button class="primary">Registrar</button>
      </div>
    </form>
  </dialog>
</template>
