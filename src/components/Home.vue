<script setup>
import { computed } from 'vue';
import {
  Package,
  Layers,
  Wallet,
  TriangleAlert,
  ArrowRight,
  Monitor,
  Laptop,
  HardDrive,
  Keyboard,
} from 'lucide-vue-next';
import { order, summary } from '../utils/inventory';
import { formatPrice } from '../utils/format';
const props = defineProps(['items']);
const stats = computed(() => summary(props.items));
const icons = {
  Monitores: Monitor,
  Laptops: Laptop,
  Almacenamiento: HardDrive,
  Periféricos: Keyboard,
};
const groups = computed(() => [
  ['En stock', props.items.filter((p) => p.stock > p.stockMinimo).length, '#12856f'],
  ['Stock bajo', props.items.filter((p) => p.stock && p.stock <= p.stockMinimo).length, '#efac43'],
  ['Agotados', stats.value.out, '#e5625d'],
]);
</script>
<template>
  <section class="metrics">
    <article
      v-for="[icon, title, value] in [
        [Package, 'Productos', items.length],
        [Layers, 'Unidades', stats.units],
        [Wallet, 'Valor del inventario', formatPrice(stats.value)],
        [TriangleAlert, 'Por reponer', stats.need.length],
      ]"
      :key="title"
    >
      <i><component :is="icon" /></i>
      <div>
        {{ title }}<strong>{{ value }}</strong>
      </div>
    </article>
  </section>
  <div class="dashboard">
    <article>
      <header>
        <h2>Prioridad de compra</h2>
        <a href="#productos">Ver productos <ArrowRight /></a>
      </header>
      <div v-if="!stats.need.length" class="empty">No hay compras pendientes.</div>
      <div v-for="p in stats.need.slice(0, 5)" :key="p.id" class="line">
        <i><component :is="icons[p.categoria] || Package" /></i>
        <div class="grow">
          <b>{{ p.nombre }}</b
          ><small>{{ p.stock }} disponibles · Objetivo {{ p.stockObjetivo }}</small>
        </div>
        <span class="tag" :class="{ red: !p.stock }">{{ p.stock ? 'Stock bajo' : 'Agotado' }}</span>
        <b>+{{ order(p) }} uds.</b>
      </div>
      <footer>
        <span>Compra estimada · {{ stats.count }} uds.</span
        ><strong>{{ formatPrice(stats.budget) }}</strong>
      </footer>
    </article>
    <article>
      <h2>Estado del inventario</h2>
      <div class="ring">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" stroke="#eef1f5" />
          <circle
            v-for="([name, count, color], i) in groups"
            :key="name"
            cx="60"
            cy="60"
            r="52"
            :stroke="color"
            pathLength="100"
            :stroke-dasharray="Math.max(0, (count * 100) / (items.length || 1) - 0.9) + ' 100'"
            :stroke-dashoffset="
              (-groups.slice(0, i).reduce((s, g) => s + g[1], 0) * 100) / (items.length || 1)
            "
          />
        </svg>
        <div>
          <strong>{{ items.length }}</strong
          >Productos
        </div>
      </div>
      <p class="legend" v-for="[name, count, color] in groups" :key="name">
        <span :style="{ background: color }" />{{ name }}<b>{{ count }}</b>
      </p>
    </article>
  </div>
</template>
