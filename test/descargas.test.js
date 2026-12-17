import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registrarDescarga } from '../descargas.js';

test('cancelar solo retira archivos nuevos de la descarga sin referencias', async (t) => {
  const base = await mkdtemp(join(tmpdir(), 'prueba-ollama-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const dir = join(base, 'blobs');
  await mkdir(dir);
  const [previo, nuevo, parcial, instalado, otra, ajeno] = 'abcdef'
    .split('')
    .map((c) => 'sha256-' + c.repeat(64));
  const crear = (nombre) => writeFile(join(dir, nombre), 'test');
  await crear(previo);
  const registro = await registrarDescarga(base);
  for (const id of [previo, nuevo, parcial, instalado, otra])
    registro.registrar(id.replace('-', ':'));
  for (const archivo of [
    nuevo,
    parcial + '-partial',
    parcial + '-partial-0',
    instalado,
    otra,
    ajeno,
  ])
    await crear(archivo);
  await mkdir(join(base, 'manifests'));
  await writeFile(
    join(base, 'manifests', 'latest'),
    JSON.stringify({ digest: instalado.replace('-', ':') })
  );
  await registro.revertir((id) => id === otra);
  assert.deepEqual((await readdir(dir)).sort(), [previo, instalado, otra, ajeno]);
});
