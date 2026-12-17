// El archivo se interpreta en el navegador. Solo se envía el texto o la imagen.
const maxTexto = 50000;

async function leerPdf(datos) {
  const pdf = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdf.GlobalWorkerOptions.workerSrc = worker;
  const tarea = pdf.getDocument({ data: datos, isEvalSupported: false, useSystemFonts: true });
  try {
    const doc = await tarea.promise;
    let texto = '';
    for (let i = 1; i <= doc.numPages && texto.length < maxTexto; i++) {
      const pagina = await doc.getPage(i);
      const contenido = await pagina.getTextContent();
      texto +=
        contenido.items.map((item) => (item.str || '') + (item.hasEOL ? '\n' : ' ')).join('') +
        '\n';
      pagina.cleanup();
    }
    if (!texto.trim())
      throw new Error(
        'Este PDF no tiene texto extraíble. Adjunta una captura de la página con un modelo de visión.'
      );
    return texto;
  } finally {
    await tarea.destroy();
  }
}

function xml(datos) {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(datos), 'application/xml');
  if (doc.querySelector('parsererror'))
    throw new Error('El documento está dañado o no tiene un formato válido.');
  return doc;
}

async function leerOffice(datos, ext) {
  const { unzipSync } = await import('fflate');
  const rutas = {
    docx: /^word\/document\.xml$/,
    pptx: /^ppt\/slides\/slide\d+\.xml$/,
    xlsx: /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/,
    odt: /^content\.xml$/,
  };
  let total = 0;
  const archivos = unzipSync(datos, {
    filter: (entrada) => {
      if (!rutas[ext].test(entrada.name)) return false;
      total += entrada.originalSize;
      if (total > 24 * 1024 * 1024)
        throw new Error(
          'El documento es demasiado grande para procesarlo. Exporta una parte como texto.'
        );
      return true;
    },
  });
  const nodos = (doc, tag) => Array.from(doc.getElementsByTagNameNS('*', tag));
  const cadenas = archivos['xl/sharedStrings.xml'];
  const textos = cadenas ? nodos(xml(cadenas), 'si').map((n) => n.textContent) : [];
  let texto = '';
  for (const ruta of Object.keys(archivos).sort((a, b) =>
    a.localeCompare(b, 'es', { numeric: true })
  )) {
    if (ruta === 'xl/sharedStrings.xml') continue;
    const doc = xml(archivos[ruta]);
    if (ext === 'xlsx') {
      for (const fila of nodos(doc, 'row')) {
        texto +=
          nodos(fila, 'c')
            .map((c) => {
              const valor = nodos(c, 'v')[0]?.textContent;
              return c.getAttribute('t') === 's' ? textos[valor] : (valor ?? c.textContent);
            })
            .join('\t') + '\n';
        if (texto.length >= maxTexto) break;
      }
    } else {
      texto +=
        nodos(doc, 'p')
          .map((p) => p.textContent)
          .join('\n') + '\n';
    }
    if (texto.length >= maxTexto) break;
  }
  return texto;
}

async function leerImagen(file) {
  const imagen = await createImageBitmap(file);
  try {
    const escala = Math.min(1, 2048 / Math.max(imagen.width, imagen.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(imagen.width * escala));
    canvas.height = Math.max(1, Math.round(imagen.height * escala));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imagen, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.92);
  } finally {
    imagen.close();
  }
}

export async function leerArchivo(file) {
  if (!file.size) throw new Error('El archivo está vacío.');
  if (file.size > 50 * 1024 * 1024)
    throw new Error('El límite por archivo es de 50 MB. Elige uno más pequeño.');
  const ext = file.name.split('.').pop().toLowerCase();
  if (
    (file.type.startsWith('image/') || /^(png|jpe?g|webp|gif|bmp|avif)$/.test(ext)) &&
    ext !== 'svg'
  ) {
    return { imagen: await leerImagen(file) };
  }
  if (/^(audio|video)\//.test(file.type))
    throw new Error(
      'El chat no puede procesar este audio o vídeo. Adjunta su transcripción en TXT.'
    );
  let texto;
  if (ext === 'pdf' || file.type === 'application/pdf')
    texto = await leerPdf(new Uint8Array(await file.arrayBuffer()));
  else if (['docx', 'pptx', 'xlsx', 'odt'].includes(ext))
    texto = await leerOffice(new Uint8Array(await file.arrayBuffer()), ext);
  else {
    const bytes = new Uint8Array(await file.slice(0, maxTexto * 4).arrayBuffer());
    const encoding =
      bytes[0] === 255 && bytes[1] === 254
        ? 'utf-16le'
        : bytes[0] === 254 && bytes[1] === 255
          ? 'utf-16be'
          : 'utf-8';
    try {
      texto = new TextDecoder(encoding, { fatal: true }).decode(bytes, {
        stream: bytes.length < file.size,
      });
      if (/[\x00-\x08\x0e-\x1f]/.test(texto)) throw new Error();
    } catch {
      throw new Error(
        'El chat no puede extraer texto de este formato. Convierte el archivo a PDF con texto o TXT en UTF-8.'
      );
    }
  }
  if (!texto.trim())
    throw new Error('No se encontró texto legible. Prueba a exportar el contenido como TXT.');
  return {
    texto: texto.slice(0, maxTexto),
    documento: ['pdf', 'docx', 'pptx', 'xlsx', 'odt'].includes(ext),
  };
}
