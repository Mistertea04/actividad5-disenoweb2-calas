import test from 'node:test';
import assert from 'node:assert/strict';
import { movementContext } from '../src/utils/movements.js';
const salida = {
  type: 'Salida',
  name: 'Laptop Lenovo ThinkPad E14',
  date: '16/12/2026, 10:52:52 p. m.',
  delta: -2,
  stock: 1,
};
const moves = [
  { ...salida, type: 'Producto eliminado', delta: -1, stock: 0 },
  { ...salida, type: 'Entrada', name: 'Monitor LG', delta: 4, stock: 6 },
  salida,
];
test('La última salida conserva fecha, cantidad, producto y saldo histórico', () => {
  for (const q of [
    'Cual fue la ultima salida?',
    '¿Cuándo se registró la última salida?',
    'Última salida de Lenovo',
  ]) {
    const { respuesta } = movementContext(q, moves, []);
    for (const value of [salida.date, salida.name, '2 unidades', 'movimiento: 1'])
      assert.ok(respuesta.includes(value));
  }
});
test('La entrada, el movimiento general y el historial vacío se distinguen', () => {
  assert.match(movementContext('última entrada', moves, []).respuesta, /Monitor LG/);
  assert.match(movementContext('último movimiento', moves, []).respuesta, /Producto eliminado/);
  assert.match(movementContext('última salida', [], []).respuesta, /No hay registros/);
});
test('Los análisis reciben contexto y otras preguntas mantienen su flujo', () => {
  assert.equal(movementContext('Analiza las salidas', moves, []).movimientos.totalRegistrado, 1);
  assert.equal(movementContext('¿Qué está agotado?', moves, []), null);
});
