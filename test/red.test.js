import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as pausa } from 'node:timers/promises';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test(
  'dos dispositivos comparten una descarga y uno puede salir sin interrumpir al otro',
  { timeout: 30000 },
  async (t) => {
    let peticiones = 0;
    let terminar;
    const ollama = createServer((req, res) => {
      if (req.url === '/api/tags') return res.end('{"models":[]}');
      if (req.url !== '/api/pull') return res.writeHead(404).end();
      peticiones++;
      res.write('{"status":"pulling","completed":1,"total":2}\n');
      terminar = () => res.end('{"status":"success"}\n');
    });
    ollama.listen(0, '127.0.0.1');
    await once(ollama, 'listening');
    const dir = await mkdtemp(join(tmpdir(), 'ollama-http-'));
    const app = spawn(process.execPath, ['server.js'], {
      env: {
        ...process.env,
        PORT: '0',
        OLLAMA_API: 'http://127.0.0.1:' + ollama.address().port,
        OLLAMA_MODELS: dir,
      },
    });
    t.after(async () => {
      app.kill();
      ollama.closeAllConnections();
      ollama.close();
      await rm(dir, { recursive: true, force: true });
    });
    const [log] = await once(app.stdout, 'data');
    const base = String(log).match(/http:\/\/localhost:\d+/)[0];
    const url = base + '/api/downloads';
    const crear = (id, modelName) =>
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, modelName }),
      });
    const uno = 'a'.repeat(32),
      dos = 'b'.repeat(32);
    assert.equal((await crear(uno, 'demo')).status, 202);
    assert.equal((await crear(dos, 'demo:latest')).status, 202);
    assert.equal((await crear(dos, 'demo:latest')).status, 200);
    async function esperar(predicado) {
      for (let i = 0; i < 100; i++) {
        const evento = await (await fetch(url + '/' + dos)).json();
        if (predicado(evento)) return;
        await pausa(50);
      }
      assert.fail('No llegó el estado esperado');
    }
    await esperar((e) => e.porcentaje === 50);
    const resultado = await (await fetch(url + '/' + uno, { method: 'DELETE' })).json();
    assert.equal(resultado.compartida, true);
    assert.equal((await fetch(url + '/' + uno)).status, 404);
    terminar();
    await esperar((e) => e.type === 'complete');
    assert.equal(peticiones, 1);
    assert.equal((await fetch(base + '/api/ollama/estado')).status, 200);
  }
);
