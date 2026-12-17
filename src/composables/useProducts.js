import { ref, watch } from 'vue'

const STORAGE_KEY = 'inventario-computacion:productos'

const seedProducts = [
  {
    id: 'demo-laptop',
    nombre: 'Laptop Lenovo ThinkPad E14',
    categoria: 'Laptops',
    marca: 'Lenovo',
    precio: 18999,
    stock: 3,
    stockMinimo: 4,
    stockObjetivo: 8,
  },
  {
    id: 'demo-teclado',
    nombre: 'Teclado mecánico Keychron K2',
    categoria: 'Periféricos',
    marca: 'Keychron',
    precio: 2199,
    stock: 8,
    stockMinimo: 4,
    stockObjetivo: 15,
  },
  {
    id: 'demo-monitor',
    nombre: 'Monitor LG UltraGear 27"',
    categoria: 'Monitores',
    marca: 'LG',
    precio: 6499,
    stock: 2,
    stockMinimo: 3,
    stockObjetivo: 6,
  },
  {
    id: 'demo-ssd',
    nombre: 'SSD Samsung 980 Pro 1 TB',
    categoria: 'Almacenamiento',
    marca: 'Samsung',
    precio: 2799,
    stock: 0,
    stockMinimo: 2,
    stockObjetivo: 10,
  },
]

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `producto-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
}

function normalizarEnteroNoNegativo(value, fallback) {
  const numero = Number(value)
  if (!Number.isFinite(numero) || numero < 0) return fallback
  return Math.trunc(numero)
}

function normalizeProduct(entry = {}) {
  const precio = Number(entry.precio)
  const stock = Number(entry.stock)
  const stockNormalizado = Number.isFinite(stock) && stock > 0 ? Math.trunc(stock) : 0
  const stockMinimo = normalizarEnteroNoNegativo(entry.stockMinimo, 2)
  const stockObjetivo = Math.max(
    normalizarEnteroNoNegativo(entry.stockObjetivo, Math.max(stockMinimo, stockNormalizado)),
    stockMinimo,
  )

  return {
    id: typeof entry.id === 'string' && entry.id ? entry.id : createId(),
    nombre: String(entry.nombre ?? '').trim(),
    categoria: String(entry.categoria ?? '').trim(),
    marca: String(entry.marca ?? '').trim(),
    precio: Number.isFinite(precio) && precio >= 0 ? precio : 0,
    stock: stockNormalizado,
    stockMinimo,
    stockObjetivo,
  }
}

function cloneSeedProducts() {
  return seedProducts.map((product) => ({ ...product }))
}

function loadProducts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return cloneSeedProducts()

    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return cloneSeedProducts()

    return parsed
      .filter((entry) => entry && typeof entry === 'object')
      .map(normalizeProduct)
      .filter((product) => product.nombre && product.categoria)
  } catch (error) {
    console.warn('No se pudo leer el inventario guardado; se usan datos de ejemplo.', error)
    return cloneSeedProducts()
  }
}

function saveProducts(products) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(products))
  } catch (error) {
    console.warn('No se pudo guardar el inventario en localStorage.', error)
  }
}

const products = ref(loadProducts())

// Guarda el estado inicial (incluidos los ejemplos) en la primera visita.
saveProducts(products.value)

watch(
  products,
  (value) => {
    saveProducts(value)
  },
  { deep: true },
)

function addProduct(data) {
  const product = normalizeProduct({ ...data, id: createId() })
  products.value = [...products.value, product]
  return product
}

function updateProduct(id, changes) {
  const current = products.value.find((product) => product.id === id)
  if (!current) return null

  const updated = normalizeProduct({ ...current, ...changes, id })
  products.value = products.value.map((product) => (product.id === id ? updated : product))
  return updated
}

function removeProduct(id) {
  const exists = products.value.some((product) => product.id === id)
  if (!exists) return false

  products.value = products.value.filter((product) => product.id !== id)
  return true
}

export { addProduct, products, removeProduct, updateProduct }
