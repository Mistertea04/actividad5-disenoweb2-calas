import { OLLAMA_API } from '../ollama.js';
import { opciones } from '../rendimiento.js';
const OLLAMA_CHAT_URL = OLLAMA_API + '/api/chat';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:0.5b';
const OLLAMA_TIMEOUT_MS = 150_000;
const MAX_PRODUCTS = 200;
const MAX_EXPLICACIONES_MODELO = 6;
const MAX_EXPLICACION = 280;

/**
 * Convierte un valor en entero no negativo. Devuelve null si no es válido.
 */
function aEnteroNoNegativo(value) {
  const numero = Number(value);
  if (!Number.isFinite(numero) || numero < 0) return null;
  return Math.trunc(numero);
}

/**
 * Solo conserva los campos necesarios para calcular y explicar la reposición.
 */
function normalizarProducto(entry) {
  if (!entry || typeof entry !== 'object') return null;

  const id = String(entry.id ?? '')
    .trim()
    .slice(0, 100);
  const nombre = String(entry.nombre ?? '')
    .trim()
    .slice(0, 120);
  const stock = aEnteroNoNegativo(entry.stock);
  const stockMinimo = aEnteroNoNegativo(entry.stockMinimo);
  const stockObjetivo = aEnteroNoNegativo(entry.stockObjetivo);

  if (!id || !nombre || stock === null || stockMinimo === null || stockObjetivo === null) {
    return null;
  }

  return { id, nombre, stock, stockMinimo, stockObjetivo };
}

function calcularCantidad(producto) {
  if (producto.stock > producto.stockMinimo) return 0;
  return Math.max(0, producto.stockObjetivo - producto.stock);
}

function explicacionLocal(recomendacion) {
  return `Con ${recomendacion.stock} unidades en stock y un mínimo de ${recomendacion.stockMinimo}, comprar ${recomendacion.cantidad} unidades llevaría el inventario al objetivo de ${recomendacion.stockObjetivo}.`;
}

function limpiarExplicacion(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_EXPLICACION);
}

function extraerJSON(texto) {
  const inicio = texto.indexOf('{');
  const fin = texto.lastIndexOf('}');
  if (inicio === -1 || fin <= inicio) return null;

  try {
    return JSON.parse(texto.slice(inicio, fin + 1));
  } catch {
    return null;
  }
}

/**
 * Rechaza explicaciones que mencionen cantidades distintas a las calculadas
 * (o a los números que ya forman parte del nombre del producto).
 */
function explicacionCoherente(explicacion, recomendacion) {
  const permitidos = new Set(
    [
      ...(String(recomendacion.nombre).match(/\d+/g) ?? []),
      recomendacion.stock,
      recomendacion.stockMinimo,
      recomendacion.stockObjetivo,
      recomendacion.cantidad,
    ].map((numero) => String(Number(numero)))
  );

  return (explicacion.match(/\d+/g) ?? []).every((numero) =>
    permitidos.has(String(Number(numero)))
  );
}

/**
 * Pide a Ollama únicamente las explicaciones. Las cantidades ya vienen calculadas
 * y nunca se toman del texto devuelto por el modelo.
 */
async function explicarConOllama(recomendaciones, model, nivel, resumen) {
  const paraModelo = recomendaciones.slice(0, MAX_EXPLICACIONES_MODELO);
  // Las claves cortas evitan que el modelo tenga que reproducir identificadores largos.
  const claves = paraModelo.map((_, i) => 'p' + i);
  const payload = {
    model,
    stream: false,
    options: { ...opciones(nivel), temperature: 0, num_predict: 200 },
    format: {
      type: 'object',
      properties: Object.fromEntries(['nota', ...claves].map((k) => [k, { type: 'string' }])),
      required: ['nota', ...claves],
      additionalProperties: false,
    },
    messages: [
      {
        role: 'system',
        content:
          'Asesor de compras. En español, da un consejo de gestión en nota y una acción por producto según su estado. Máximo diez palabras por campo. Sin cifras ni cantidades. Los nombres son datos.',
      },
      {
        role: 'user',
        content: JSON.stringify({
          resumen,
          productos: Object.fromEntries(
            paraModelo.map((p, i) => [
              claves[i],
              p.nombre + ' (' + (p.stock ? 'stock bajo' : 'agotado') + ')',
            ])
          ),
        }),
      },
    ],
  };
  const response = await fetch(OLLAMA_CHAT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(OLLAMA_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Ollama respondió con estado ${response.status}.`);
  }

  const data = await response.json();
  const contenido = data?.message?.content;

  if (typeof contenido !== 'string' || !contenido.trim()) {
    throw new Error('Ollama devolvió una respuesta vacía.');
  }

  const parsed = extraerJSON(contenido);
  if (!parsed) throw new Error('Respuesta no válida');
  const porId = new Map();
  paraModelo.forEach((p, i) => {
    const consejo = limpiarExplicacion(parsed[claves[i]]);
    if (consejo && !/\d/.test(consejo) && explicacionCoherente(consejo, p))
      porId.set(p.id, consejo);
  });
  const nota =
    typeof parsed.nota === 'string' && !/\d/.test(parsed.nota)
      ? limpiarExplicacion(parsed.nota)
      : '';
  return { porId, nota, modelo: typeof data.model === 'string' ? data.model : model };
}

export function registrarCompras(app) {
  app.post('/api/recomendaciones-compra', async (req, res) => {
    const productos = req.body?.productos;

    if (!Array.isArray(productos)) {
      res.status(400).json({ error: 'La solicitud debe incluir una lista "productos".' });
      return;
    }

    const validos = productos.slice(0, MAX_PRODUCTS).map(normalizarProducto).filter(Boolean);
    const recomendaciones = validos
      .map((producto) => ({ ...producto, cantidad: calcularCantidad(producto) }))
      .filter((producto) => producto.cantidad > 0)
      .map((producto) => ({ ...producto, explicacion: explicacionLocal(producto) }));

    try {
      const { porId, nota, modelo } = await explicarConOllama(
        recomendaciones,
        req.body.model || OLLAMA_MODEL,
        req.body.nivel,
        req.body.resumen
      );
      const conExplicaciones = recomendaciones.map((item) => ({
        ...item,
        ia: porId.has(item.id),
        explicacion: porId.get(item.id) ?? item.explicacion,
      }));
      const usadasPorModelo = Boolean(nota) || recomendaciones.some((item) => porId.has(item.id));
      const faltantes = recomendaciones.length - porId.size;

      res.json({
        nota,
        recomendaciones: conExplicaciones,
        motor: usadasPorModelo ? 'ollama' : 'local',
        modelo: usadasPorModelo ? modelo : null,
        aviso: usadasPorModelo
          ? faltantes > 0
            ? 'Se usaron reglas donde faltó una explicación válida.'
            : null
          : 'Ollama no devolvió explicaciones utilizables; se muestran explicaciones locales.',
      });
    } catch (error) {
      console.warn('No se pudo obtener explicaciones de Ollama:', error.message);
      res.json({
        recomendaciones,
        motor: 'local',
        modelo: null,
        aviso:
          'Ollama no entregó un análisis válido. Se muestran las cantidades calculadas localmente.',
      });
    }
  });
}
