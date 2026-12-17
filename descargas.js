import { readdir, readFile, stat, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';

const raiz = process.env.OLLAMA_MODELS || join(homedir(), '.ollama', 'models');
const patron = /^(sha256-[a-f0-9]{64})(?:-partial(?:-\d+)?)?$/;

async function archivos(dir) {
  try {
    return await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function referencias(dir, usados) {
  for (const entrada of await archivos(dir)) {
    const ruta = join(dir, entrada.name);
    if (entrada.isDirectory()) await referencias(ruta, usados);
    else if (entrada.isFile()) {
      const texto = await readFile(ruta, 'utf8');
      JSON.parse(texto);
      for (const digest of texto.match(/sha256[:-][a-f0-9]{64}/g) || []) {
        usados.add(digest.replace(':', '-'));
      }
    } else throw new Error('No se pudo comprobar el manifiesto.');
  }
}

export async function registrarDescarga(base = raiz) {
  const dir = join(base, 'blobs');
  const previos = new Set((await archivos(dir)).map((f) => f.name.match(patron)?.[1]));
  const capas = new Set();
  return {
    capas,
    registrar(digest) {
      if (/^sha256:[a-f0-9]{64}$/.test(digest)) capas.add(digest.replace(':', '-'));
    },
    async revertir(otras) {
      if (!capas.size) return;
      // Ollama puede tardar en cerrar los archivos tras cortar la conexión.
      await esperar(700);
      const candidatos = new Map();
      for (const f of await archivos(dir)) {
        const id = f.name.match(patron)?.[1];
        if (!f.isFile() || !capas.has(id) || previos.has(id)) continue;
        const ruta = join(dir, f.name);
        candidatos.set(ruta, { id, antes: await stat(ruta) });
      }
      if (!candidatos.size) return;
      await esperar(500);
      const usados = new Set();
      for (const carpeta of ['manifests', 'manifests-v2']) {
        await referencias(join(base, carpeta), usados);
      }
      for (const [ruta, { id, antes }] of candidatos) {
        if (usados.has(id) || otras(id)) continue;
        try {
          const ahora = await stat(ruta);
          if (
            antes.ino !== ahora.ino ||
            antes.mtimeMs !== ahora.mtimeMs ||
            antes.size !== ahora.size
          ) {
            throw new Error('Ollama todavía está escribiendo en la descarga.');
          }
          await unlink(ruta);
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
    },
  };
}
