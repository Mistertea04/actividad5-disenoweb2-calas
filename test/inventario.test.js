import test from 'node:test';
import assert from 'node:assert/strict';
import { order, summary, adjust } from '../src/utils/inventory.js';
const p = { stock: 2, stockMinimo: 2, stockObjetivo: 5, precio: 10 };
test('El mínimo activa la compra hasta el objetivo', () => {
  assert.equal(order(p), 3);
  assert.equal(order({ ...p, stock: 3 }), 0);
  assert.equal(order({ ...p, stockObjetivo: 2 }), 0);
});
test('Prioriza agotados y calcula el presupuesto', () => {
  const s = summary([p, { ...p, stock: 0 }]);
  assert.equal(s.need[0].stock, 0);
  assert.equal(s.budget, 80);
  assert.equal(s.value, 20);
  assert.equal(summary([]).count, 0);
});
test('Protege saldos y rechaza fracciones', () => {
  assert.equal(adjust(2, -2), 0);
  for (const n of [-3, 1.5, 0, NaN]) assert.throws(() => adjust(2, n));
});
