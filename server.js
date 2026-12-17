import { registrarCompras } from './server/index.js';
import { registrarOllama, OLLAMA_API, ollamaLocal } from './ollama.js';
import { catalogo } from './catalogo.js';
import { evaluar, opciones } from './rendimiento.js';
import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'node:fs';
import fetch from 'node-fetch';
import { registrarDescarga } from './descargas.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

const descargasModelos = new Map();

// Sirve la interfaz compilada con Vite (`npm run build` genera `dist/`).
// Los lectores de documentos (PDF/Office) y Vue van incluidos en el bundle;
// `public/` se conserva como fuente de catalogo.json en desarrollo.
app.use((req, res, next) => {
  res.set('X-Frame-Options', req.path === '/chat.html' ? 'SAMEORIGIN' : 'DENY');
  next();
});
const distDir = join(__dirname, 'dist');
const hayDist = existsSync(join(distDir, 'index.html'));
if (hayDist) app.use(express.static(distDir));
app.use(express.static(join(__dirname, 'public')));

// Admite solicitudes JSON de hasta 50 MB para incluir imágenes en Base64.
app.use(express.json({ limit: '50mb' }));

// No se permiten etiquetas remotas para inferencia ni para nuevas descargas.
app.use('/api', (req, res, next) => {
  if (/[-:]cloud$/i.test(String(req.body?.model || req.body?.modelName || '').trim()))
    return res.status(400).json({ error: 'Selecciona un modelo local.' });
  next();
});
registrarOllama(app);
registrarCompras(app);

app.get('/api/catalogo', async (req, res) => res.json(await catalogo()));

// Consulta los modelos instalados en Ollama.
app.get('/api/models', async (req, res) => {
  try {
    const response = await fetch(`${OLLAMA_API}/api/tags`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Ollama respondió con HTTP ${response.status}.`);
    const data = await response.json();
    data.models = data.models.filter(
      (m) => !m.remote_model && !m.remote_host && !/[-:]cloud$/i.test(m.name)
    );
    res.setHeader('Cache-Control', 'no-store');
    const verificando = [...descargasModelos]
      .filter(([, d]) => d.verificando && !d.terminada)
      .map(([clave]) => clave);
    res.json({ ...data, verificando, rendimiento: evaluar(data.models) });
  } catch (error) {
    console.error('Error al consultar la lista de modelos:', error);
    res.status(503).json({ error: 'No se pudo consultar la lista de modelos de Ollama.' });
  }
});

// El iterador del flujo propaga la cancelación al bloque catch de cada solicitud.
async function* leerLineas(flujo) {
  flujo.setEncoding('utf8');
  let pendiente = '';
  for await (const fragmento of flujo) {
    const partes = (pendiente + fragmento).split('\n');
    pendiente = partes.pop();
    yield* partes;
  }
  if (pendiente) yield pendiente;
}

// Convierte el flujo JSON por líneas de Ollama en los eventos del gestor.
async function descargarDesdeOllama(nombreModelo, descarga, emitir) {
  const { signal } = descarga.controlador;
  let sondeo;
  let verificandoDesde;
  let finalizada = false;
  const confirmar = () => {
    if (finalizada || signal.aborted) return;
    finalizada = true;
    emitir({ type: 'complete', data: 'Modelo disponible.' });
  };

  // Durante el cálculo del hash Ollama puede pasar minutos sin emitir líneas.
  // Consulta el registro de modelos sin iniciar una segunda descarga.
  async function comprobarRegistro() {
    let disponible = false;
    let responde = false;
    try {
      const lista = await fetch(OLLAMA_API + '/api/tags', {
        signal: AbortSignal.timeout(10000),
      });
      if (lista.ok) {
        const { models } = await lista.json();
        disponible = models.some((m) => claveModelo(m.name) === claveModelo(nombreModelo));
        responde = true;
      }
    } catch {
      // Una consulta fallida no interrumpe la verificación local.
    }
    if (finalizada || signal.aborted) return;
    if (disponible) {
      confirmar();
      // Cierra solo el flujo pendiente. El modelo ya figura en Ollama.
      descarga.controlador.abort();
      return;
    }
    emitir({
      type: 'progress',
      verificandoDesde,
      data: !responde
        ? 'Esperando confirmación de Ollama…'
        : descarga.escribiendo
          ? 'Guardando el modelo…'
          : 'Verificando archivos en el disco…',
    });
    sondeo = setTimeout(comprobarRegistro, 12000);
  }
  try {
    const lista = await fetch(OLLAMA_API + '/api/tags', { signal });
    if (!lista.ok) throw new Error('No se pudo consultar Ollama.');
    const { models } = await lista.json();
    if (models.some((m) => claveModelo(m.name) === claveModelo(nombreModelo))) {
      emitir({ type: 'complete', data: 'Modelo disponible.' });
      return;
    }
    if (ollamaLocal || process.env.OLLAMA_MODELS) descarga.registro = await registrarDescarga();
    if (signal.aborted) return;
    const respuesta = await fetch(OLLAMA_API + '/api/pull', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: nombreModelo, stream: true }),
      signal,
    });
    if (!respuesta.ok) {
      const detalle = await respuesta.json().catch(() => null);
      throw new Error(detalle?.error || 'Ollama respondió con HTTP ' + respuesta.status);
    }

    const lineas = leerLineas(respuesta.body);
    try {
      for await (const linea of lineas) {
        if (!linea.trim()) continue;
        const { status, total, completed, error, digest } = JSON.parse(linea);
        descarga.registro?.registrar(digest);
        if (error) throw new Error(error);
        if (status === 'success') {
          confirmar();
          return;
        }

        // Los bytes informados por Ollama corresponden a la capa que se está descargando.
        const porcentaje =
          total > 0 && Number.isFinite(completed)
            ? Math.max(0, Math.min(100, Math.round((completed / total) * 100)))
            : null;
        let mensaje = 'Preparando la descarga…';
        if (porcentaje !== null) mensaje = 'Descargando archivos del modelo…';
        if (status?.startsWith('verifying')) mensaje = 'Verificando la descarga…';
        if (status?.startsWith('writing')) {
          descarga.escribiendo = true;
          mensaje = 'Guardando el modelo…';
        }
        if (!verificandoDesde && (status?.startsWith('verifying') || descarga.escribiendo)) {
          verificandoDesde = Date.now();
          descarga.verificando = true;
          sondeo = setTimeout(comprobarRegistro, 12000);
        }
        emitir({ type: 'progress', data: mensaje, porcentaje, verificandoDesde });
      }
    } finally {
      respuesta.body.destroy();
    }
    throw new Error('La descarga terminó sin confirmación de Ollama.');
  } catch (error) {
    if (!signal.aborted && !finalizada) {
      console.error('Error al descargar el modelo:', error);
      emitir({
        type: 'error',
        data: 'Ollama no pudo descargar el modelo. ' + error.message.slice(0, 300),
      });
    }
  } finally {
    finalizada = true;
    clearTimeout(sondeo);
  }
}

function claveModelo(nombre) {
  return nombre
    .trim()
    .toLowerCase()
    .replace(/:latest$/, '');
}

// Los clientes de red consultan una tarea independiente de la conexión HTTP.
const suscripciones = new Map();
app.get('/api/downloads/:id', (req, res) => {
  const tarea = suscripciones.get(req.params.id);
  if (!tarea) return res.status(404).json({ error: 'La descarga ya no está registrada.' });
  res.set('Cache-Control', 'no-store').json(tarea.evento);
});

app.post(['/api/models/pull', '/api/downloads'], (req, res) => {
  const asincrona = req.path === '/api/downloads';
  const id = req.body?.id;
  if (asincrona && (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)))
    return res.status(400).json({ error: 'Identificador de descarga inválido.' });
  const nombreModelo = req.body?.modelName;
  if (typeof nombreModelo !== 'string' || !nombreModelo.trim()) {
    return res.status(400).json({ error: 'El nombre del modelo es obligatorio.' });
  }

  // Las pestañas comparten la descarga del mismo modelo, con o sin «:latest».
  const clave = claveModelo(nombreModelo);
  if (
    !/^[a-z0-9_][a-z0-9_.-]*(?:\/[a-z0-9_][a-z0-9_.-]*)*(?::[a-z0-9_][a-z0-9_.-]*)?$/.test(
      nombreModelo.trim().toLowerCase()
    )
  ) {
    return res
      .status(400)
      .json({ error: 'Indica un modelo de la biblioteca de Ollama, por ejemplo qwen2.5:0.5b.' });
  }
  if (asincrona && suscripciones.has(id)) return res.json(suscripciones.get(id).evento);
  let descarga = descargasModelos.get(clave);
  if (descarga?.controlador.signal.aborted) {
    return res.status(409).json({ error: 'Todavía se está limpiando la descarga anterior.' });
  }
  const nueva = !descarga;
  if (nueva) {
    descarga = {
      evento: { type: 'progress', data: 'Conectando con Ollama…' },
      clientes: new Set(),
      controlador: new AbortController(),
      ultimoEvento: null,
    };
    descargasModelos.set(clave, descarga);
  }

  clearTimeout(descarga.abandono);
  if (asincrona) {
    suscripciones.set(id, descarga);
    descarga.clientes.add({ idDescarga: id });
    res.status(202).json(descarga.evento);
  } else {
    // Compatibilidad con los clientes anteriores que leen eventos en vivo.
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.flushHeaders();
    descarga.clientes.add(res);
    res.idDescarga = req.body.id;
    res.on('close', () => {
      descarga.clientes.delete(res);
      if (!descarga.clientes.size && descargasModelos.get(clave) === descarga) {
        // Una interrupción del navegador no equivale a pulsar Cancelar.
        if (!descarga.terminada && !descarga.verificando) descarga.controlador.abort();
        if (descarga.verificando && !descarga.terminada) {
          descarga.abandono = setTimeout(() => descarga.controlador.abort(), 30 * 60 * 1000);
        }
      }
    });

    if (descarga.ultimoEvento) res.write(descarga.ultimoEvento);
  }
  if (!nueva) return;

  descarga.fin = descargarDesdeOllama(nombreModelo.trim(), descarga, (evento) => {
    descarga.evento = evento;
    if (evento.type === 'complete') descarga.terminada = true;
    descarga.ultimoEvento = `data: ${JSON.stringify(evento)}\n\n`;
    for (const cliente of descarga.clientes) cliente.write?.(descarga.ultimoEvento);
  })
    .then(async () => {
      if (descarga.terminada || !descarga.controlador.signal.aborted) return;
      if (descarga.verificando && !descarga.canceladaPorUsuario) return;
      try {
        // Una cancelación puede coincidir con la escritura final del manifiesto.
        // Solo revierte una instalación nueva que llegó a esa fase.
        if (descarga.escribiendo && descarga.canceladaPorUsuario) {
          const lista = await fetch(OLLAMA_API + '/api/tags', {
            signal: AbortSignal.timeout(5000),
          });
          if (!lista.ok) throw new Error('No se pudo verificar la cancelación.');
          const nuevo = (await lista.json()).models.find((m) => claveModelo(m.name) === clave);
          if (nuevo) {
            const borrado = await borrarEnOllama(nuevo.name);
            if (!borrado.ok && borrado.status !== 404)
              throw new Error('No se pudo revertir la instalación.');
          }
        }
        await descarga.registro?.revertir((id) =>
          [...descargasModelos.values()].some(
            (otra) => otra !== descarga && otra.registro?.capas.has(id)
          )
        );
      } catch (error) {
        console.error('Limpieza de descarga incompleta:', error);
        descarga.incompleta = true;
      }
    })
    .finally(() => {
      clearTimeout(descarga.abandono);
      if (descargasModelos.get(clave) === descarga) descargasModelos.delete(clave);
      for (const cliente of descarga.clientes) {
        cliente.end?.();
        if (suscripciones.get(cliente.idDescarga) === descarga) {
          setTimeout(() => suscripciones.delete(cliente.idDescarga), 15 * 60 * 1000).unref();
        }
      }
      descarga.clientes.clear();
    });
});

app.delete('/api/downloads/:id', async (req, res) => {
  for (const descarga of descargasModelos.values()) {
    const cliente = [...descarga.clientes].find((c) => c.idDescarga === req.params.id);
    if (!cliente || descarga.terminada) continue;
    descarga.clientes.delete(cliente);
    suscripciones.delete(req.params.id);
    const compartida = descarga.clientes.size > 0;
    if (!compartida) {
      descarga.canceladaPorUsuario = true;
      descarga.controlador.abort();
      await descarga.fin;
    }
    cliente.end?.();
    return res.json({
      compartida,
      incompleta: Boolean(descarga.incompleta),
      remota: !compartida && !descarga.registro,
    });
  }
  res.status(409).json({ error: 'La descarga ya terminó o no está activa.' });
});

// Consulta la información de un modelo en Ollama.
app.get('/api/models/:name', async (req, res) => {
  try {
    const modelName = req.params.name;
    const response = await fetch(`${OLLAMA_API}/api/show`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: modelName }),
    });
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Error al consultar la información del modelo:', error);
    res.status(500).json({ error: 'No se pudo consultar la información del modelo.' });
  }
});

function borrarEnOllama(model) {
  return fetch(OLLAMA_API + '/api/delete', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model }),
    signal: AbortSignal.timeout(30000),
  });
}

// Ollama gestiona las capas compartidas de los modelos instalados.
app.delete('/api/models/:name', async (req, res) => {
  const model = req.params.name;
  if (descargasModelos.has(claveModelo(model))) {
    return res.status(409).json({ error: 'Espera a que termine la descarga.' });
  }
  try {
    const respuesta = await borrarEnOllama(model);
    if (!respuesta.ok)
      return res.status(respuesta.status).json({ error: 'Ollama no pudo eliminar el modelo.' });
    res.sendStatus(204);
  } catch {
    res.status(503).json({ error: 'No se pudo confirmar la eliminación con Ollama.' });
  }
});

// Reenvía la solicitud de chat a Ollama y transmite al navegador el texto de la respuesta.
app.post('/api/chat', async (req, res) => {
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  let timeout;
  const renovar = () => {
    clearTimeout(timeout);
    timeout = setTimeout(() => controller.abort(), 120000);
  };
  renovar();
  try {
    if (!req.body.model) {
      return res.status(400).json({ error: 'El nombre del modelo es obligatorio.' });
    }

    const respuestaOllama = await fetch(`${OLLAMA_API}/api/chat`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: req.body.model,
        messages: req.body.messages,
        stream: true,
        options: {
          ...opciones(req.body.nivel),
          temperature: 0.7,
          top_k: 40,
          top_p: 0.9,
        },
      }),
    });

    if (!respuestaOllama.ok) {
      const detalleError = await respuestaOllama.text();
      throw new Error(`Error de la API de Ollama: ${respuestaOllama.statusText}. ${detalleError}`);
    }

    // Indica que se enviará texto progresivamente, sin almacenarlo en caché.
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // Ollama envía objetos JSON por líneas. El navegador recibe el contenido de cada mensaje.
    const lineas = leerLineas(respuestaOllama.body);
    let hayTexto = false;
    for await (const linea of lineas) {
      if (!linea.trim()) continue;
      const datos = JSON.parse(linea);
      if (datos.error) throw new Error(datos.error);
      if (datos.message?.content) {
        renovar();
        hayTexto = true;
        res.write(datos.message.content);
      }
      if (datos.done) {
        if (!hayTexto) throw new Error('Respuesta vacía');
        return res.end();
      }
    }
    throw new Error('Transmisión incompleta');
  } catch (error) {
    if (res.destroyed) return;
    console.error('Error al procesar el chat:', error);
    if (res.headersSent) return res.destroy();
    if (controller.signal.aborted) {
      return res
        .status(504)
        .json({ error: 'Ollama no respondió en dos minutos. Prueba con un modelo más pequeño.' });
    }
    if (
      req.body.messages?.some((m) => m.images?.length) &&
      /does not support (?:image|vision)|image input|not support.*image|multimodal|no vision/i.test(
        error.message
      )
    ) {
      return res.status(422).json({
        error:
          'Este modelo no puede analizar imágenes. Selecciona un modelo con visión o envía la pregunta sin adjuntos.',
      });
    }
    const memoria = /memory|out of ram|allocate/i.test(error.message);
    res.status(502).json({
      error: memoria
        ? 'Ollama no tiene suficiente memoria. Cierra otras aplicaciones o elige un modelo más pequeño.'
        : 'Ollama no pudo generar la respuesta. Comprueba que esté abierto y que el modelo esté disponible.',
    });
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
});

// SPA: cualquier ruta no-API devuelve la interfaz compilada.
if (hayDist) {
  app.get('*', (req, res) => res.sendFile(join(distDir, 'index.html')));
}

const servidor = app.listen(PORT, () => {
  console.log(`Servidor disponible en http://localhost:${servidor.address().port}`);
});
