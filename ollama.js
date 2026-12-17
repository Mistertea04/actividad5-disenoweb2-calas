import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import { join, delimiter } from 'node:path';
import fetch from 'node-fetch';

const local = process.env.LOCALAPPDATA;
const windows = process.platform === 'win32' && local;
const binario = windows && join(local, 'Programs', 'Ollama', 'ollama.exe');
const gestor = windows && join(local, 'Microsoft', 'WindowsApps', 'winget.exe');

async function existe(ruta) {
  if (!ruta) return false;
  try {
    await access(ruta);
    return true;
  } catch {
    return false;
  }
}

async function detectar() {
  if (await existe(binario)) return 'iniciar';
  const rutas = (process.env.PATH || '').split(delimiter).filter(Boolean);
  const nombre = process.platform === 'win32' ? 'ollama.exe' : 'ollama';
  if ((await Promise.all(rutas.map((dir) => existe(join(dir, nombre))))).some(Boolean))
    return 'cerrado';
  return (await existe(gestor)) ? 'instalar' : 'guia';
}

export const OLLAMA_API = (process.env.OLLAMA_API || 'http://localhost:11434').replace(/\/+$/, '');
export const ollamaLocal = ['localhost', '127.0.0.1', '[::1]'].includes(
  new URL(OLLAMA_API).hostname
);

async function disponible() {
  try {
    const r = await fetch(OLLAMA_API + '/api/tags', { signal: AbortSignal.timeout(4000) });
    return r.ok && Array.isArray((await r.json()).models);
  } catch {
    return false;
  }
}

function ejecutar(accion) {
  return new Promise((resolve, reject) => {
    const instalar = accion === 'instalar';
    const proceso = spawn(
      instalar ? gestor : binario,
      instalar
        ? [
            'install',
            '--id',
            'Ollama.Ollama',
            '--exact',
            '--source',
            'winget',
            '--silent',
            '--disable-interactivity',
            '--accept-source-agreements',
            '--accept-package-agreements',
          ]
        : ['serve'],
      { shell: false, windowsHide: true, stdio: 'ignore', detached: !instalar }
    );
    proceso.once('error', reject);
    if (instalar)
      proceso.once('exit', (codigo) =>
        codigo === 0 ? resolve() : reject(new Error('WinGet no terminó correctamente.'))
      );
    else
      proceso.once('spawn', () => {
        proceso.unref();
        resolve();
      });
  });
}

// La operación usa exclusivamente programas y argumentos definidos aquí.
export function asistenteOllama(
  comprobar = disponible,
  detectarEstado = detectar,
  lanzar = ejecutar
) {
  let tarea;
  let fase;
  let inicio;
  async function estado() {
    if (await comprobar()) {
      if (!tarea) fase = null;
      return 'listo';
    }
    if (fase === 'iniciando' && Date.now() - inicio > 60000) fase = 'fallo';
    return fase || (await detectarEstado());
  }
  async function comenzar(accion) {
    if (tarea) return fase;
    const actual = await estado();
    if (tarea || actual !== accion || !['iniciar', 'instalar'].includes(accion)) return actual;
    fase = accion === 'instalar' ? 'instalando' : 'iniciando';
    inicio = Date.now();
    tarea = (async () => {
      if (accion === 'instalar') {
        await lanzar('instalar');
        if (await comprobar()) {
          fase = null;
          return;
        }
        if ((await detectarEstado()) !== 'iniciar') {
          fase = 'cerrado';
          return;
        }
      }
      inicio = Date.now();
      fase = 'iniciando';
      await lanzar('iniciar');
    })()
      .catch((error) => {
        console.error('No se pudo preparar Ollama:', error.message);
        fase = 'fallo';
      })
      .finally(() => {
        tarea = null;
      });
    return fase;
  }
  return { estado, comenzar };
}

export function accesoLocal(req) {
  const bucle = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
  const host = req.get('host');
  if (
    !bucle.includes(req.socket.remoteAddress) ||
    !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)
  )
    return false;
  return (
    req.method === 'GET' || (req.get('origin') === 'http://' + host && req.is('application/json'))
  );
}

export function registrarOllama(app) {
  const asistente = asistenteOllama();
  app.get('/api/ollama/estado', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const estado = await asistente.estado();
    res.json({
      estado: estado === 'listo' || (ollamaLocal && accesoLocal(req)) ? estado : 'remoto',
      sistema: process.platform,
    });
  });
  app.post('/api/ollama/preparar', async (req, res) => {
    if (!ollamaLocal || !accesoLocal(req)) return res.sendStatus(403);
    res.json({ estado: await asistente.comenzar(req.body?.accion), sistema: process.platform });
  });
}
