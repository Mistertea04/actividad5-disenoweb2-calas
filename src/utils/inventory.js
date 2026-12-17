// El modelo solo interpreta los datos. Las cantidades siempre proceden de esta regla.
export function order(p) {
  return p.stock <= p.stockMinimo ? Math.max(0, p.stockObjetivo - p.stock) : 0;
}
export function summary(items) {
  const need = items.filter(order).sort((a, b) => a.stock - b.stock);
  return {
    need,
    out: items.filter((p) => !p.stock).length,
    units: items.reduce((n, p) => n + p.stock, 0),
    value: items.reduce((n, p) => n + p.stock * p.precio, 0),
    budget: need.reduce((n, p) => n + order(p) * p.precio, 0),
    count: need.reduce((n, p) => n + order(p), 0),
  };
}
export function adjust(stock, delta) {
  if (
    !Number.isSafeInteger(delta) ||
    !delta ||
    !Number.isSafeInteger(stock + delta) ||
    stock + delta < 0
  )
    throw new Error('Usa unidades enteras y no retires más de las disponibles.');
  return stock + delta;
}
