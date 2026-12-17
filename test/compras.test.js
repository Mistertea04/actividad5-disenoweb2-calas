import test from 'node:test';
import assert from 'node:assert/strict';
import { registrarCompras } from '../server/index.js';

test('La IA solo selecciona acciones válidas y no sustituye cantidades', async (t) => {
  let handler;
  registrarCompras({
    post(path, fn) {
      assert.equal(path, '/api/recomendaciones-compra');
      handler = fn;
    },
  });
  const productos = [
    { id: 'ssd', nombre: 'SSD', stock: 0, stockMinimo: 2, stockObjetivo: 10 },
    { id: 'monitor', nombre: 'Monitor', stock: 2, stockMinimo: 3, stockObjetivo: 6 },
  ];
  const req = { body: { productos, model: 'qwen2.5:0.5b', nivel: 1 } };
  let result;
  const res = {
    json(data) {
      result = data;
    },
  };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = JSON.parse(init.body);
    assert.equal(body.options.num_ctx, 2048);
    assert.equal(body.model, req.body.model);
    assert.ok(body.format.properties.p0.enum.includes('urgente'));
    return Response.json({
      message: { content: JSON.stringify({ nota: 'urgencia', p0: 'urgente', p1: 'comprar 999' }) },
    });
  });
  await handler(req, res);
  assert.equal(result.motor, 'ollama');
  assert.equal(result.recomendaciones[0].ia, true);
  assert.equal(result.recomendaciones[1].ia, false);
  assert.deepEqual(
    result.recomendaciones.map((p) => p.cantidad),
    [10, 4]
  );
  assert.ok(!JSON.stringify(result).includes('999'));
});
