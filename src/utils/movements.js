const normalize = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// Los registros ya están ordenados del más reciente al más antiguo.
// El signo de una edición o eliminación no la convierte en entrada o salida.
export function movementContext(text, moves, items) {
  const q = normalize(text);
  const types = [
    [/\b(salidas?|retiros?)\b/, 'Salida'],
    [/\b(entradas?|ingresos?)\b/, 'Entrada'],
    [/\b(movimientos?|cambios?|historial)\b/, 'Movimiento'],
  ];
  const matches = types.filter(([pattern]) => pattern.test(q));
  if (!matches.length) return null;
  const type = matches.length === 1 ? matches[0][1] : 'Movimiento';
  const rows = moves.filter((m) => type === 'Movimiento' || m.type === type);
  const recent = { tipo: type, totalRegistrado: rows.length, recientes: rows.slice(0, 5) };

  // Solo resolver directamente preguntas inequívocas. Los análisis siguen en Ollama.
  const query = q.match(
    /^(?:(?:dime|muestrame|dame|indica|quiero saber|puedes decirme|me dices) )?(?:(?:cual|cuando|que|cuanto|a que hora|en que fecha|que dia) )?(?:(?:fue|es|hubo|ocurrio|se registro|se hizo) )?(?:la |el )?(?:ultima|ultimo|mas reciente) (?:salida|entrada|retiro|ingreso|movimiento|cambio)(?: (?:registrad[ao]|realizad[ao]))?(?: (?:de|del|para) (.+))?$/
  );
  if (!query || matches.length !== 1) return { movimientos: recent };
  const target = query[1]?.replace(/^(la |el |producto )/, '');
  let filtered = rows;
  if (target && !['inventario', 'almacen', 'stock', 'productos', 'mercaderia'].includes(target)) {
    const names = [...new Set([...items.map((p) => p.nombre), ...moves.map((m) => m.name)])];
    const candidates = names.filter((n) => normalize(n).includes(target));
    if (!candidates.length) return { movimientos: recent };
    filtered = rows.filter((m) => candidates.includes(m.name));
  }
  const m = filtered[0];
  if (!m)
    return {
      respuesta:
        'No hay registros de ' +
        type.toLowerCase() +
        (target ? ' para ' + target : '') +
        ' en el historial guardado.',
    };
  const units = Math.abs(m.delta);
  const quantity = units + ' ' + (units === 1 ? 'unidad' : 'unidades');
  const detail = m.type === 'Salida' ? 'Salieron' : m.type === 'Entrada' ? 'Entraron' : null;
  const action = detail
    ? (units === 1 ? (m.type === 'Salida' ? 'Salió' : 'Entró') : detail) +
      ' ' +
      quantity +
      ' de ' +
      m.name
    : m.type + ' · ' + m.name + ' (' + (m.delta > 0 ? '+' : '') + m.delta + ')';
  return {
    respuesta:
      m.type + ' · ' + m.date + '\n' + action + '. Saldo tras el movimiento: ' + m.stock + '.',
  };
}
