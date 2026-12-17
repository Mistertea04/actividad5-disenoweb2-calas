import { computed, reactive, ref } from 'vue';

const consejos = [
  'Para equipos con poca memoria. Los mensajes largos pueden recortarse.',
  'Para consultas cotidianas. Admite más texto con un consumo moderado.',
  'Para textos largos. Puede ralentizar otras aplicaciones.',
  'Para equipos con memoria de sobra. Procesar textos largos puede tardar más.',
];
const estadosRiesgo = {
  bajo: 'Estabilidad probable',
  medio: 'Posible lentitud',
  alto: 'Riesgo de bloqueo',
  desconocido: 'Sin estimación',
};
export const etiquetasPotencia = ['Baja', 'Media', 'Alta', 'Máxima'];

// Nivel de potencia (contexto/lote/hilos) según el equipo y el modelo.
export function usePower() {
  const nivel = ref(0);
  const automatico = ref(true);
  const datos = ref(null);
  const modelo = ref('');

  const perfil = computed(() =>
    datos.value?.resultados.find(
      (m) => m.nombre.replace(/:latest$/, '') === modelo.value.replace(/:latest$/, '')
    )
  );
  const contexto = computed(() => datos.value?.perfiles[nivel.value]?.num_ctx ?? 1024);
  const riesgo = computed(() => perfil.value?.riesgos[nivel.value] || 'desconocido');
  const riesgoPorNivel = (n) => perfil.value?.riesgos[n] || 'desconocido';
  const estado = computed(
    () => etiquetasPotencia[nivel.value] + ' · ' + estadosRiesgo[riesgo.value]
  );
  const dispositivo = computed(() => {
    const equipo = datos.value?.equipo;
    return equipo
      ? modelo.value +
          ' · ' +
          equipo.libre.toFixed(1) +
          ' de ' +
          equipo.total.toFixed(1) +
          ' GiB de RAM libres · ' +
          equipo.cpu +
          ' hilos disponibles'
      : 'Sin datos del equipo. Empieza con potencia baja.';
  });
  const consejo = computed(() =>
    riesgo.value === 'alto'
      ? nivel.value
        ? 'Baja la potencia o elige un modelo más pequeño.'
        : 'Incluso en baja puede faltar RAM. Cierra aplicaciones o usa un modelo más pequeño.'
      : consejos[nivel.value]
  );
  const ajustes = computed(() => {
    const opciones = datos.value?.perfiles[nivel.value];
    return opciones
      ? 'Contexto de ' +
          opciones.num_ctx +
          ' tokens · Lote de ' +
          opciones.num_batch +
          ' · Hilos de CPU ' +
          opciones.num_thread
      : '';
  });

  function configurar(info, nombre) {
    if (nombre !== modelo.value) automatico.value = true;
    modelo.value = nombre;
    datos.value = info;
    if (automatico.value) nivel.value = perfil.value?.nivel ?? 0;
  }

  // Vuelve a consultar /api/models para refrescar la estimación del equipo.
  async function refrescar() {
    const actual = modelo.value;
    try {
      const respuesta = await fetch('/api/models', {
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      });
      const info = await respuesta.json();
      if (modelo.value === actual) configurar(info.rendimiento, actual);
    } catch {
      if (modelo.value === actual) configurar(null, actual);
    }
  }

  function fijar(valor) {
    automatico.value = false;
    nivel.value = Number(valor);
  }

  function activarAutomatico() {
    automatico.value = true;
    if (perfil.value) nivel.value = perfil.value.nivel ?? 0;
  }

  return reactive({
    nivel,
    automatico,
    datos,
    modelo,
    perfil,
    contexto,
    riesgo,
    riesgoPorNivel,
    estado,
    dispositivo,
    consejo,
    ajustes,
    configurar,
    refrescar,
    fijar,
    activarAutomatico,
  });
}
