import { computed, reactive, ref } from 'vue';
import { crearId } from '../utils/format.js';
import { leerArchivo } from '../utils/lectura.js';

// Archivo adjunto (imagen o documento) y su compatibilidad con el modelo.
// `disponible` es una función: si el modelo puede conversar ahora mismo.
export function useAttachments({ potencia, gestor, prompt, disponible }) {
  const actual = ref(null);

  function limite() {
    if (!actual.value) return 0;
    return Math.max(
      0,
      Math.floor(potencia.contexto * 1.8) - prompt.value.length - actual.value.nombre.length - 150
    );
  }

  const revision = computed(() => {
    const ficha = actual.value;
    if (!ficha) return { texto: '', estado: 'ok', bloquea: false, alternativo: null };
    const base = { alternativo: null };
    if (ficha.error) return { ...base, texto: ficha.error, estado: 'warning', bloquea: true };
    if (ficha.cargando)
      return { ...base, texto: 'Leyendo archivo…', estado: 'loading', bloquea: true };
    if (!disponible()) {
      return {
        ...base,
        texto: 'Selecciona un modelo para comprobar la compatibilidad.',
        estado: 'warning',
        bloquea: true,
      };
    }
    const modelos = [...gestor.modelos.values()];
    const modelo = modelos.find((m) => gestor.clave(m.name) === gestor.clave(gestor.modeloActual));
    const admite = (m) =>
      m.capabilities?.includes('completion') &&
      (!ficha.imagen || m.capabilities.includes('vision'));
    if (!modelo || !admite(modelo)) {
      const alternativo = modelos.find(admite);
      const motivo = !modelo?.capabilities?.length
        ? 'No se pudo confirmar que el modelo lea este archivo.'
        : modelo.name +
          (ficha.imagen ? ' no admite imágenes.' : ' no permite conversar con este texto.');
      return {
        texto:
          motivo +
          (alternativo
            ? ''
            : ficha.imagen
              ? ' Añade un modelo con visión, como llava-llama3.'
              : ' Selecciona un modelo de chat.'),
        estado: 'warning',
        bloquea: true,
        alternativo,
      };
    }
    if (ficha.imagen)
      return {
        ...base,
        texto: modelo.name + ' puede analizar la imagen.',
        estado: 'ok',
        bloquea: false,
      };
    const cantidad = limite();
    if (!cantidad)
      return {
        ...base,
        texto: 'No queda espacio para el archivo. Acorta la pregunta o aumenta el contexto.',
        estado: 'warning',
        bloquea: true,
      };
    if (ficha.texto.length > cantidad) {
      return {
        ...base,
        texto:
          'Se enviarán solo los primeros ' +
          cantidad +
          ' caracteres a ' +
          modelo.name +
          '. Puedes aumentar la potencia para incluir más texto.',
        estado: 'warning',
        bloquea: false,
      };
    }
    return {
      ...base,
      texto:
        modelo.name +
        (ficha.documento
          ? ' puede leer el texto extraído, sin imágenes ni formato.'
          : ' puede leer el texto del archivo.'),
      estado: 'ok',
      bloquea: false,
    };
  });

  const extension = computed(() =>
    actual.value?.nombre.includes('.')
      ? actual.value.nombre.split('.').pop().toUpperCase().slice(0, 6)
      : 'ARCH'
  );

  function quitar() {
    actual.value = null;
    const entrada = document.getElementById('fileInput');
    if (entrada) entrada.value = '';
  }

  async function seleccionar(file) {
    if (!file) return;
    const ficha = { token: crearId(), nombre: file.name, cargando: true };
    actual.value = ficha;
    try {
      const datos = await leerArchivo(file);
      if (actual.value?.token !== ficha.token) return;
      actual.value = { ...ficha, ...datos, cargando: false };
    } catch (error) {
      if (actual.value?.token !== ficha.token) return;
      actual.value = {
        ...ficha,
        cargando: false,
        error:
          error.name === 'PasswordException'
            ? 'El PDF está protegido. Adjunta una copia sin contraseña.'
            : error.message?.match(/^(El |No |La )/)
              ? error.message
              : 'No se pudo leer el archivo. Comprueba el formato o exporta una copia en TXT o PNG.',
      };
    }
  }

  function contenido(pregunta) {
    const ficha = actual.value;
    if (!ficha) return pregunta;
    if (ficha.imagen) return pregunta || '¿Qué hay en esta imagen?';
    const fragmento = (ficha.texto || '').slice(0, limite());
    return (
      'Archivo adjunto ' +
      JSON.stringify(ficha.nombre) +
      '\n' +
      fragmento +
      '\n\nPetición del usuario\n' +
      (pregunta || 'Resume el contenido del archivo.')
    );
  }

  return reactive({ actual, revision, extension, quitar, seleccionar, contenido });
}
