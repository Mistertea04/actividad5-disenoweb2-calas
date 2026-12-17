import { computed, onUnmounted, reactive, ref } from 'vue';

const textos = {
  instalar: [
    'Instalar Ollama',
    'Para usar las distintas funcionalidades del chat, instala Ollama en tu dispositivo. Al aceptar, WinGet instalará Ollama en segundo plano y aceptará los acuerdos del paquete y su origen.',
    'Aceptar',
  ],
  iniciar: [
    'Abrir Ollama',
    'Ollama está instalado, pero no responde. ¿Quieres iniciar el servicio local?',
    'Iniciar Ollama',
  ],
  instalando: [
    'Instalando Ollama…',
    'Puedes ocultar esta ventana. Te avisaremos cuando Ollama esté listo. Si Windows solicita autorización, sigue sus indicaciones.',
  ],
  iniciando: [
    'Iniciando Ollama…',
    'Estamos comprobando la conexión con el servicio local. Puedes ocultar esta ventana.',
  ],
  cerrado: [
    'Abre Ollama',
    'Ollama está instalado. Abre la aplicación o ejecuta el siguiente comando en una terminal.',
    'Comprobar ahora',
  ],
  guia: [
    'Instalar Ollama',
    'Para usar las distintas funcionalidades del chat, instala Ollama en tu dispositivo. La instalación automática no está disponible aquí.',
    'Comprobar ahora',
  ],
  fallo: [
    'No se pudo iniciar Ollama automáticamente',
    'Si ya instalaste Ollama, abre la aplicación. Si aún no lo tienes, sigue estos pasos.',
    'Comprobar ahora',
  ],
  remoto: [
    'Ollama no está disponible',
    'Instala o inicia Ollama en el equipo que ejecuta el servidor de este chat. La instalación automática solo se permite desde ese equipo.',
    'Comprobar ahora',
  ],
  desconectado: [
    'Sin conexión con el servidor',
    'Comprueba que el servidor del chat siga en ejecución. Volveremos a comprobar la conexión automáticamente.',
    'Reintentar',
  ],
};

// Asistente de primer uso: detecta si Ollama no responde y ofrece
// instalarlo/iniciarlo (solo cuando el servidor es el propio equipo).
export function useOllamaSetup({ avisoApi }) {
  const fase = ref(null);
  const sistema = ref('');
  const abierto = ref(false);
  const pendiente = ref(false);
  const bloqueado = ref(false); // clase `sin-ollama` en <body>
  const gestorRef = ref(null);
  let temporizador;
  let activado = false;

  const titulo = computed(() => (fase.value ? textos[fase.value][0] : ''));
  const texto = computed(() => {
    if (!fase.value) return '';
    let t = textos[fase.value][1];
    if (fase.value === 'cerrado') t += '\nollama serve';
    return t;
  });
  const accion = computed(() => (fase.value ? textos[fase.value][2] : undefined));
  const mostrarAyuda = computed(() => ['guia', 'fallo', 'remoto'].includes(fase.value));
  const pasos = computed(() =>
    sistema.value === 'win32'
      ? 'Ejecuta OllamaSetup.exe y sigue las instrucciones. Si tienes WinGet, también puedes instalarlo desde PowerShell.'
      : sistema.value === 'darwin'
        ? 'Descarga la versión para macOS y mueve Ollama a Aplicaciones.'
        : 'Elige tu sistema y sigue las instrucciones del sitio oficial.'
  );
  const comando = computed(() =>
    sistema.value === 'win32' ? 'winget install --id Ollama.Ollama --exact --source winget' : ''
  );
  const indicador = computed(() => titulo.value + ' · Ver detalles');

  function mostrar(nuevaFase, nuevoSistema) {
    fase.value = nuevaFase;
    sistema.value = nuevoSistema || sistema.value;
    bloqueado.value = true;
  }

  async function consultar(accionPreparar = null, abrir = false) {
    if (pendiente.value) return;
    pendiente.value = true;
    clearTimeout(temporizador);
    try {
      const opciones = { cache: 'no-store', signal: AbortSignal.timeout(12000) };
      if (accionPreparar)
        Object.assign(opciones, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accion: accionPreparar }),
        });
      const respuesta = await fetch(
        accionPreparar ? '/api/ollama/preparar' : '/api/ollama/estado',
        opciones
      );
      if (!respuesta.ok) throw new Error();
      const datos = await respuesta.json();
      if (datos.estado === 'listo') {
        const gestor = gestorRef.value;
        const registro = await gestor.consultarModelos();
        await gestor.cargarModelos(true, registro);
        abierto.value = false;
        fase.value = null;
        bloqueado.value = false;
        if (activado) {
          avisoApi.aviso(
            'Ollama está listo',
            registro.models.length
              ? 'Ya puedes seleccionar un modelo para conversar.'
              : 'Abre el selector y pulsa «Añadir modelo» para descargar tu primer modelo.'
          );
          activado = false;
        }
        return;
      }
      mostrar(datos.estado, datos.sistema);
    } catch {
      mostrar('desconectado');
    } finally {
      pendiente.value = false;
      if (fase.value) {
        if (abrir) abierto.value = true;
        const espera = ['instalando', 'iniciando'].includes(fase.value) ? 3000 : 10000;
        temporizador = setTimeout(() => consultar(), espera);
      }
    }
  }

  function comprobar(gestor) {
    gestorRef.value = gestor;
    consultar(null, true);
  }

  function ocultar() {
    abierto.value = false;
  }

  function verDetalles() {
    abierto.value = true;
  }

  function ejecutarAccion() {
    const accionPreparar = ['instalar', 'iniciar'].includes(fase.value) ? fase.value : null;
    if (accionPreparar) activado = true;
    consultar(accionPreparar);
  }

  onUnmounted(() => clearTimeout(temporizador));

  return reactive({
    fase,
    sistemaRef: sistema,
    abierto,
    pendiente,
    bloqueado,
    titulo,
    texto,
    accion,
    mostrarAyuda,
    pasos,
    comando,
    indicador,
    comprobar,
    consultar,
    ocultar,
    verDetalles,
    ejecutarAccion,
  });
}
