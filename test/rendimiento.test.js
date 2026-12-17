import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluar, opciones } from '../rendimiento.js';

const modelo = (name, gib) => ({ name, size: gib * 1024 ** 3 });
const grande = modelo('grande', 5.2);
const chico = modelo('chico', 1);
const equipo = { cpu: 2, libre: 3, total: 8 };

test('avisa de riesgo incluso en baja si el único modelo supera la RAM libre', () => {
  const { resultados, sugerido } = evaluar([grande], equipo);
  assert.equal(sugerido, grande.name);
  assert.equal(resultados[0].nivel, 0);
  assert.deepEqual(resultados[0].riesgos, Array(4).fill('alto'));
});

test('elige un modelo de chat con margen según el equipo', () => {
  const lista = [grande, chico, { ...modelo('vector', 8), capabilities: ['embedding'] }];
  const limitado = evaluar(lista, equipo);
  assert.equal(limitado.sugerido, chico.name);
  assert.deepEqual(limitado.resultados[1].riesgos, ['bajo', 'medio', 'alto', 'alto']);
  const potente = evaluar(lista, { cpu: 12, libre: 20, total: 32 });
  assert.equal(potente.sugerido, grande.name);
  assert.equal(potente.resultados[0].nivel, 3);
});

test('sin datos suficientes evita recomendar un modelo y limita los ajustes', () => {
  assert.equal(evaluar([], equipo).sugerido, undefined);
  assert.equal(evaluar([{ name: 'local' }], equipo).resultados[0].riesgos[0], 'desconocido');
  assert.deepEqual(opciones(99, 2), opciones(0, 2));
  assert.deepEqual(opciones(3, 2), { num_ctx: 8192, num_batch: 512, num_thread: 2 });
});
