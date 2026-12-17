import { summary, order } from '../utils/inventory';
// Una misma instantánea nutre la burbuja y el PDF. Incluso sin IA se mantiene el plan completo.
export async function analyze(items, profile) {
  const stats = summary(items);
  const rows = stats.need.map((p) => ({
    ...p,
    cantidad: order(p),
    explicacion: 'Reponer hasta el objetivo de ' + p.stockObjetivo + ' unidades.',
  }));
  const result = { stats, rows, model: '', notice: '' };
  try {
    if (!profile?.model) {
      const res = await fetch('/api/models', { signal: AbortSignal.timeout(18000) });
      if (!res.ok) throw Error('Ollama no está disponible. Comprueba el servicio local.');
      const data = await res.json();
      const model =
        data.models.find((m) => m.name === localStorage.getItem('modeloActual'))?.name ||
        data.rendimiento?.sugerido ||
        data.models[0]?.name;
      if (!model) throw Error('Abre el chat para descargar un modelo.');
      profile = { model, nivel: 0 };
    }
    const res = await fetch('/api/recomendaciones-compra', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...profile,
        productos: rows.slice(0, 6),
        resumen: {
          productos: items.length,
          unidades: stats.units,
          agotados: stats.out,
          comprar: stats.count,
        },
      }),
      signal: AbortSignal.timeout(100000),
    });
    if (!res.ok) throw Error('No se recibió el análisis de compras.');
    const data = await res.json();
    result.model = data.modelo;
    result.notice =
      rows.length > 6 && data.modelo
        ? 'La IA analiza las seis primeras prioridades. El resto usa reglas locales.'
        : data.aviso;
    result.note = data.nota;
    for (const row of rows) {
      const match = data.recomendaciones.find((r) => r.id === row.id);
      if (match) {
        row.explicacion = match.explicacion;
        row.ia = match.ia;
      }
    }
  } catch (error) {
    result.notice = error.message + ' Se muestran cálculos locales.';
  }
  return result;
}
