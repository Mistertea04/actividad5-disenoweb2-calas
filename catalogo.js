import { Agent } from 'node:https';
import tls from 'node:tls';
import fetch from 'node-fetch';

const agente = tls.getCACertificates
  ? new Agent({ ca: [...tls.getCACertificates('default'), ...tls.getCACertificates('system')] })
  : undefined;
let cache;
let siguienteConsulta = 0;

async function consultar() {
  const respuesta = await fetch('https://ollama.com/library', {
    agent: agente,
    signal: AbortSignal.timeout(12000),
  });
  if (!respuesta.ok) throw new Error('Biblioteca no disponible');
  const html = await respuesta.text();
  const enlaces = html.matchAll(/href=["']\/library\/([a-z0-9_.-]+)["']/gi);
  const nombres = [...new Set(Array.from(enlaces, (m) => m[1]))];
  if (!nombres.length) throw new Error('Catálogo vacío');
  return nombres.sort();
}

// Comparte una única consulta entre las pestañas y limita los reintentos sin conexión.
export function catalogo() {
  if (Date.now() >= siguienteConsulta) {
    siguienteConsulta = Date.now() + 3600000;
    cache = consultar().catch(() => {
      siguienteConsulta = Date.now() + 60000;
      return [];
    });
  }
  return cache;
}
