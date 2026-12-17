import { computed, reactive, ref } from 'vue';
import { crearId } from '../utils/format.js';

export function claveModelo(nombre) {
  return (nombre || '')
    .trim()
    .toLowerCase()
    .replace(/:latest$/, '');
}

// Gestor de modelos de Ollama: listado, selección, descarga y borrado.
// Es la versión reactiva de la clase GestorModelos anterior.
export function useModels({ potencia, avisoApi, alFallar }) {
  let inicio = true;
  let consulta = 0;

  const modelos = ref(new Map());
  const descargasActivas = reactive(new Map());
  const modeloActual = ref(localStorage.getItem('modeloActual') || '');
  const ausente = ref(null);
  const eliminando = ref(false);
  const gestorVisible = ref(false);

  const opciones = computed(() => {
    const nombres = new Set(modelos.value.keys());
    if (
      modeloActual.value &&
      ![...nombres].some((nombre) => claveModelo(nombre) === claveModelo(modeloActual.value))
    ) {
      nombres.add(modeloActual.value);
    }
    return [...nombres].map((nombre) => ({
      nombre,
      activo: claveModelo(nombre) === claveModelo(modeloActual.value),
      instalado: modelos.value.has(nombre),
    }));
  });

  const claseActual = computed(() => ({
    ausente: Boolean(modeloActual.value && ausente.value),
    instalado: ausente.value === false,
  }));
  const tituloActual = computed(() =>
    ausente.value == null ? '' : ausente.value ? 'Modelo sin instalar' : 'Modelo instalado'
  );
  const textoActual = computed(
    () => modeloActual.value || (modelos.value.size ? 'Selecciona un modelo' : 'Descarga un modelo')
  );

  function fijarModelo(nombre) {
    modeloActual.value = nombre;
    window.currentModel = nombre;
  }

  async function consultarModelos() {
    const response = await fetch('/api/models', {
      cache: 'no-store',
      signal: AbortSignal.timeout(18000),
    });
    if (!response.ok) throw new Error('Ollama no disponible');
    return response.json();
  }

  async function cargarModelos(preguntar = true, registro = null) {
    const nconsulta = ++consulta;
    try {
      const data = registro ?? (await consultarModelos());
      const mapa = new Map(data.models.map((model) => [model.name, model]));
      if (nconsulta !== consulta) return mapa;
      modelos.value = mapa;
      if (
        !mapa.size ||
        (!mapa.has(modeloActual.value) &&
          ![...mapa.keys()].some((n) => claveModelo(n) === claveModelo(modeloActual.value)))
      ) {
        fijarModelo('');
        localStorage.removeItem('modeloActual');
      }
      if (!modeloActual.value && data.rendimiento?.sugerido) {
        fijarModelo(data.rendimiento.sugerido);
      }
      inicio = false;
      potencia.configurar(data.rendimiento, modeloActual.value);
    } catch (error) {
      if (nconsulta !== consulta) return;
      // El asistente de configuración muestra el error de conexión.
      ausente.value = true;
      alFallar?.();
      return;
    }
    const nombre = modeloActual.value;
    const clave = claveModelo(nombre);
    ausente.value = ![...modelos.value.keys()].some((item) => claveModelo(item) === clave);
    if (nombre && preguntar && ausente.value && !descargasActivas.has(clave)) {
      avisoApi.aviso(
        'Modelo no instalado en el servidor',
        '¿Deseas instalar «' + nombre + '»?',
        () => {
          gestorVisible.value = true;
          descargarModelo(nombre);
        }
      );
    }
    return modelos.value;
  }

  // Tras recargar solo se consulta la tarea, sin volver a solicitar el modelo.
  function guardarDescargas() {
    const tareas = Array.from(descargasActivas.values(), ({ nombre, id }) => ({ nombre, id }));
    sessionStorage.setItem('descargasServidor', JSON.stringify(tareas));
  }

  function descargarModelo(nombre, id) {
    const clave = claveModelo(nombre);
    if (descargasActivas.has(clave)) return;
    const t = reactive({
      nombre,
      clave,
      id: id || crearId(),
      iniciada: Boolean(id),
      estado: 'Conectando con el servidor…',
      tiempo: '',
      porcentaje: null,
      fallos: 0,
      consultando: false,
      cancelando: false,
      timer: null,
    });
    descargasActivas.set(clave, t);
    guardarDescargas();
    consultarDescarga(t);
  }

  function terminar(t) {
    clearTimeout(t.timer);
    descargasActivas.delete(t.clave);
    guardarDescargas();
  }

  async function consultarDescarga(t) {
    if (t.consultando || t.cancelando || descargasActivas.get(t.clave) !== t) return;
    clearTimeout(t.timer);
    t.consultando = true;
    try {
      const opcionesPeticion = { cache: 'no-store', signal: AbortSignal.timeout(15000) };
      if (!t.iniciada)
        Object.assign(opcionesPeticion, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modelName: t.nombre, id: t.id }),
        });
      const r = await fetch('/api/downloads' + (t.iniciada ? '/' + t.id : ''), opcionesPeticion);
      const evento = await r.json();
      if (t.cancelando || descargasActivas.get(t.clave) !== t) return;
      if (!r.ok && r.status !== 404) {
        terminar(t);
        avisoApi.aviso(
          'No se pudo iniciar la descarga',
          evento.error || 'Comprueba el servidor de Ollama.'
        );
        return;
      }
      t.iniciada = true;
      t.estado = evento.data;
      t.porcentaje = evento.porcentaje;
      if (evento.verificandoDesde) {
        t.inicio ??= Date.now();
        const segundos = Math.floor((Date.now() - t.inicio) / 1000);
        t.tiempo = Math.floor(segundos / 60) + ':' + String(segundos % 60).padStart(2, '0');
      }
      if (evento.type !== 'progress') {
        const datos = await consultarModelos();
        if (t.cancelando || descargasActivas.get(t.clave) !== t) return;
        const encontrado = datos.models.some((m) => claveModelo(m.name) === t.clave);
        if (!encontrado && evento.type === 'complete' && (t.intentos = (t.intentos || 0) + 1) < 4)
          return;
        terminar(t);
        await cargarModelos(false, datos);
        if (encontrado) {
          if (!descargasActivas.size && claveModelo(modeloActual.value) === t.clave)
            gestorVisible.value = false;
          mostrarExito(t.nombre);
        } else
          avisoApi.aviso(
            'Instalación sin confirmar',
            evento.type === 'error'
              ? evento.data
              : 'El servidor perdió la tarea. Vuelve a iniciar la descarga.'
          );
        return;
      }
      t.fallos = 0;
    } catch {
      t.estado = 'Sin conexión con el servidor. Reintentando…';
      t.fallos++;
    } finally {
      t.consultando = false;
      if (!t.cancelando && descargasActivas.get(t.clave) === t) {
        t.timer = setTimeout(() => consultarDescarga(t), t.fallos ? 5000 : 1500);
      }
    }
  }

  async function cancelar(t) {
    t.cancelando = true;
    t.estado = 'Cancelando…';
    clearTimeout(t.timer);
    try {
      const r = await fetch('/api/downloads/' + t.id, {
        method: 'DELETE',
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw new Error();
      const resultado = await r.json();
      terminar(t);
      if (resultado.compartida)
        avisoApi.aviso(
          'Descarga compartida',
          'Otro dispositivo o pestaña sigue descargando este modelo.'
        );
      else if (resultado.incompleta || resultado.remota)
        avisoApi.aviso(
          'Descarga cancelada',
          'Ollama puede conservar archivos parciales en el servidor para reanudar la descarga.'
        );
    } catch {
      t.cancelando = false;
      avisoApi.aviso(
        'Cancelación sin confirmar',
        'Se volverá a consultar el estado en el servidor.'
      );
      if (!t.consultando) consultarDescarga(t);
    }
  }

  function mostrarExito(nombreModelo) {
    avisoApi.mostrar({
      titulo: 'Modelo descargado correctamente',
      mensaje: '«' + nombreModelo + '» está instalado y listo para usar.',
      exito: true,
    });
  }

  function confirmarEliminacion(nombre) {
    avisoApi.mostrar({
      titulo: '¿Eliminar modelo?',
      mensaje:
        'Se eliminará «' +
        nombre +
        '» del servidor para todos los dispositivos. Para volver a usarlo tendrás que descargarlo de nuevo.',
      aceptarTexto: 'Eliminar',
      cancelarTexto: 'Cancelar',
      peligro: true,
      onAceptar: () => eliminarModelo(nombre),
    });
  }

  async function eliminarModelo(nombre) {
    if (eliminando.value) return;
    eliminando.value = true;
    try {
      const respuesta = await fetch('/api/models/' + encodeURIComponent(nombre), {
        method: 'DELETE',
      });
      if (!respuesta.ok && respuesta.status !== 404) {
        const datos = await respuesta.json();
        throw new Error(datos.error);
      }
      const mapa = new Map(modelos.value);
      mapa.delete(nombre);
      modelos.value = mapa;
      if (claveModelo(nombre) === claveModelo(modeloActual.value)) {
        fijarModelo('');
        localStorage.removeItem('modeloActual');
        ausente.value = true;
      }
      await cargarModelos(false);
    } catch (error) {
      avisoApi.aviso('No se pudo eliminar el modelo', error.message);
    } finally {
      eliminando.value = false;
    }
  }

  function seleccionarModelo(nombreModelo) {
    inicio = false;
    potencia.configurar(null, nombreModelo);
    fijarModelo(nombreModelo);
    localStorage.setItem('modeloActual', nombreModelo);
    ausente.value = null;
    return cargarModelos();
  }

  const api = {
    modelos,
    descargasActivas,
    modeloActual,
    ausente,
    eliminando,
    gestorVisible,
    opciones,
    claseActual,
    tituloActual,
    textoActual,
    clave: claveModelo,
    consultarModelos,
    cargarModelos,
    descargarModelo,
    consultarDescarga,
    cancelar,
    confirmarEliminacion,
    eliminarModelo,
    seleccionarModelo,
  };

  // Recupera las descargas que siguieran en el servidor tras una recarga.
  cargarModelos().then(() => {
    try {
      for (const { nombre, id } of JSON.parse(
        sessionStorage.getItem('descargasServidor') || '[]'
      )) {
        descargarModelo(nombre, id);
      }
    } catch {
      // No había descargas guardadas legibles.
    }
    if (descargasActivas.size) gestorVisible.value = true;
  });

  return reactive(api);
}
