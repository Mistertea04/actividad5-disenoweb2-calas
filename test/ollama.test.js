import test from 'node:test';
import assert from 'node:assert/strict';
import { asistenteOllama, accesoLocal } from '../ollama.js';

test('no instala cuando Ollama ya responde', async () => {
  let ejecuciones = 0;
  const a = asistenteOllama(
    async () => true,
    async () => 'instalar',
    async () => {
      ejecuciones++;
    }
  );
  assert.equal(await a.comenzar('instalar'), 'listo');
  assert.equal(ejecuciones, 0);
});

test('una sola instalación en segundo plano y aviso tras arrancar', async () => {
  let instalado = false;
  let listo = false;
  const acciones = [];
  let finalizar;
  const a = asistenteOllama(
    async () => listo,
    async () => (instalado ? 'iniciar' : 'instalar'),
    async (accion) => {
      acciones.push(accion);
      if (accion === 'instalar') {
        await new Promise((resolve) => (finalizar = resolve));
        instalado = true;
      }
    }
  );
  assert.equal(await a.estado(), 'instalar');
  await Promise.all([a.comenzar('instalar'), a.comenzar('instalar')]);
  assert.equal(await a.estado(), 'instalando');
  finalizar();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(acciones, ['instalar', 'iniciar']);
  assert.equal(await a.estado(), 'iniciando');
  listo = true;
  assert.equal(await a.estado(), 'listo');
});

test('sin instalador o con Ollama cerrado no ejecuta instalaciones', async () => {
  for (const fase of ['guia', 'iniciar', 'cerrado']) {
    const a = asistenteOllama(
      async () => false,
      async () => fase,
      () => assert.fail()
    );
    assert.equal(await a.comenzar('instalar'), fase);
  }
});

test('solo se admiten solicitudes de instalación del propio chat local', () => {
  const req = {
    socket: { remoteAddress: '127.0.0.1' },
    method: 'POST',
    get: (k) => (k === 'host' ? 'localhost:3000' : 'http://localhost:3000'),
    is: () => true,
  };
  assert.equal(accesoLocal(req), true);
  assert.equal(accesoLocal({ ...req, socket: { remoteAddress: '192.168.0.2' } }), false);
  assert.equal(
    accesoLocal({ ...req, get: (k) => (k === 'host' ? 'localhost:3000' : 'https://otro.example') }),
    false
  );
});
