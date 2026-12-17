const priceFormatter = new Intl.NumberFormat('es-MX', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function formatPrice(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '$ 0.00'
  return `$ ${priceFormatter.format(number)}`
}

export { formatPrice }
