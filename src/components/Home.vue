<script setup>
import { computed, ref } from 'vue';
import { ArrowUpRight, ShoppingCart, ChevronRight, CircleCheck } from 'lucide-vue-next';
import ProductArt from './ProductArt.vue';
import MetricArt from './MetricArt.vue';
import { order, summary } from '../utils/inventory';
import { formatPrice } from '../utils/format';
const props = defineProps(['items']);
const stats = computed(() => summary(props.items));
const active = ref(null);
const groups = computed(() => [
  ['En stock', props.items.filter((p) => p.stock > p.stockMinimo).length, '#0bb49b'],
  ['Stock bajo', props.items.filter((p) => p.stock && p.stock <= p.stockMinimo).length, '#ffb445'],
  ['Agotados', stats.value.out, '#fa716b'],
]);
const metrics = computed(() => [
  ['Productos', props.items.length, '#productos'],
  ['Unidades', stats.value.units, '#movimientos'],
  ['Valor del inventario', formatPrice(stats.value.value), '#productos'],
  ['Por reponer', stats.value.need.length, '#productos/reponer'],
]);
const statusUrl = (i) => '#productos/' + ['disponibles', 'bajo', 'agotados'][i];
function showGroup(i) {
  location.hash = statusUrl(i);
}
const part = (count) => (count * 100) / (props.items.length || 1);
</script>
<template>
  <section class="metrics" aria-label="Indicadores">
    <a v-for="([title, value, url], index) in metrics" :key="title" :href="url">
      <div>
        {{ title }}<strong>{{ value }}</strong>
      </div>
      <MetricArt :kind="index" />
    </a>
  </section>
  <div class="dashboard">
    <article class="priority">
      <header>
        <h2>Prioridad de compra</h2>
        <a href="#productos/reponer">Ver lista <ArrowUpRight /></a>
      </header>
      <div v-if="!stats.need.length" class="empty"><CircleCheck />No hay compras pendientes.</div>
      <div v-for="p in stats.need.slice(0, 5)" :key="p.id" class="line">
        <ProductArt :item="p" />
        <div class="grow">
          <b>{{ p.nombre }}</b
          ><small>{{ p.stock }} disponibles · Objetivo {{ p.stockObjetivo }}</small>
        </div>
        <span class="tag" :class="{ red: !p.stock }">{{ p.stock ? 'Stock bajo' : 'Agotado' }}</span>
        <b class="amount">+{{ order(p) }} uds.</b>
      </div>
      <footer>
        <ShoppingCart /><span
          >Compra estimada <small>{{ stats.count }} uds.</small></span
        ><strong>{{ formatPrice(stats.budget) }}</strong>
      </footer>
    </article>
    <article class="distribution">
      <h2>Estado del inventario</h2>
      <div class="ring">
        <svg viewBox="0 0 120 120" aria-hidden="true" @mouseleave="active = null">
          <circle cx="60" cy="60" r="50" stroke="var(--soft)" />
          <circle
            v-for="([name, count, color], i) in groups"
            :key="name"
            cx="60"
            cy="60"
            r="50"
            :stroke="color"
            pathLength="100"
            @click="showGroup(i)"
            :class="{ fade: active !== null && active !== i }"
            @mouseenter="active = i"
            :stroke-dasharray="
              Math.max(
                0,
                part(count) - (count === items.length ? 0 : Math.min(1, part(count) * 0.12))
              ) + ' 100'
            "
            :stroke-dashoffset="-part(groups.slice(0, i).reduce((s, g) => s + g[1], 0))"
          />
        </svg>
        <div>
          <strong>{{ active === null ? items.length : groups[active][1] }}</strong
          >{{ active === null ? 'Productos' : groups[active][0] }}
        </div>
      </div>
      <a
        class="legend"
        v-for="([name, count, color], i) in groups"
        :key="name"
        :href="statusUrl(i)"
        @mouseenter="active = i"
        @mouseleave="active = null"
        @focus="active = i"
        @blur="active = null"
      >
        <span :style="{ background: color }" />{{ name }}<b>{{ count }}</b
        ><small>{{ Math.round(part(count)) }}%</small><ChevronRight
      /></a>
    </article>
  </div>
</template>
