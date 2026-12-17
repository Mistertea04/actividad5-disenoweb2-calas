import { computed, onUnmounted, reactive, ref } from 'vue';

const sinMicrofono =
  'No se encontró ningún micrófono activo. Conecta o habilita un dispositivo de entrada de audio y vuelve a intentarlo.';
const permiso =
  'No hay permiso para usar el micrófono. Permite el acceso en la configuración del sitio y del sistema, y vuelve a intentarlo.';
const errores = {
  NotFoundError: sinMicrofono,
  DevicesNotFoundError: sinMicrofono,
  'audio-capture': sinMicrofono,
  NotReadableError: 'No se pudo abrir el micrófono. Comprueba si otra aplicación lo está usando.',
  NotAllowedError: permiso,
  SecurityError: permiso,
  'not-allowed': permiso,
  'service-not-allowed':
    'El navegador ha bloqueado el reconocimiento de voz. Revisa sus permisos de dictado.',
  'no-speech':
    'No se detectó voz. Comprueba que el micrófono no esté silenciado e inténtalo de nuevo.',
  network: 'El servicio de dictado no responde. Comprueba tu conexión a Internet.',
  'language-not-supported':
    'El reconocimiento de voz en español no está disponible en este navegador.',
};

// Dictado por voz con la Web Speech API: escribe en el campo de mensaje.
// `alCambiar` se invoca cuando empieza/termina una sesión (para repintar
// los controles deshabilitados); la reactividad se encarga del resto.
export function useDictation({ prompt, avisoApi, alCambiar, campoRef }) {
  const sesion = ref(null);
  const estado = ref('');
  const activo = computed(() => Boolean(sesion.value));

  function mensaje(texto = '') {
    estado.value = texto;
  }

  function finalizar(actual, error = '') {
    if (sesion.value !== actual) return;
    sesion.value = null;
    clearTimeout(actual.limite);
    actual.motor?.abort();
    mensaje();
    alCambiar?.();
    if (error) avisoApi.aviso('Dictado por voz', error);
    else campoRef?.value?.focus();
  }

  function detener() {
    const actual = sesion.value;
    if (!actual) return;
    if (!actual.motor || actual.deteniendo) return finalizar(actual);
    actual.deteniendo = true;
    mensaje('Terminando el dictado…');
    clearTimeout(actual.limite);
    actual.limite = setTimeout(() => finalizar(actual), 3000);
    actual.motor.stop();
  }

  async function iniciar() {
    const Motor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!navigator.mediaDevices?.getUserMedia) {
      avisoApi.aviso(
        'Micrófono no disponible',
        'Para dictar, abre el chat en localhost o mediante HTTPS con un navegador que admita el micrófono.'
      );
      return;
    }
    const actual = {};
    sesion.value = actual;
    alCambiar?.();
    mensaje('Comprobando el micrófono…');
    try {
      // Libera la prueba de acceso antes de que el motor abra su propia captura.
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
      const hayPista = flujo
        .getAudioTracks()
        .some((pista) => pista.readyState === 'live' && pista.enabled);
      flujo.getTracks().forEach((pista) => pista.stop());
      if (sesion.value !== actual) return;
      if (!hayPista) return finalizar(actual, sinMicrofono);
      if (!Motor)
        return finalizar(
          actual,
          'Este navegador no admite el reconocimiento de voz. Prueba con un navegador compatible o escribe tu pregunta.'
        );
      const motor = new Motor();
      actual.motor = motor;
      const previo = prompt.value;
      const separador = previo && !/\s$/.test(previo) ? ' ' : '';
      motor.lang = navigator.language?.startsWith('es-') ? navigator.language : 'es-ES';
      motor.continuous = false;
      motor.interimResults = true;
      motor.onstart = () => {
        if (sesion.value === actual && !actual.deteniendo)
          mensaje('Escuchando… Pulsa el micrófono para terminar.');
      };
      motor.onresult = (evento) => {
        if (sesion.value !== actual) return;
        const texto = Array.from(evento.results, (resultado) => resultado[0].transcript.trim())
          .join(' ')
          .trim();
        if (!texto) return;
        actual.conTexto = true;
        prompt.value = previo + separador + texto;
      };
      motor.onerror = (evento) =>
        finalizar(
          actual,
          actual.deteniendo && evento.error === 'aborted'
            ? ''
            : errores[evento.error] || 'Se interrumpió el dictado. Vuelve a intentarlo.'
        );
      motor.onend = () =>
        finalizar(actual, actual.conTexto || actual.deteniendo ? '' : errores['no-speech']);
      mensaje('Iniciando el dictado…');
      actual.limite = setTimeout(detener, 60000);
      motor.start();
    } catch (error) {
      finalizar(
        actual,
        errores[error.name] ||
          'No se pudo iniciar el dictado. Comprueba el micrófono y vuelve a intentarlo.'
      );
    }
  }

  function alternar() {
    if (sesion.value) detener();
    else iniciar();
  }

  function alTeclado(evento) {
    if (evento.key === 'Escape' && sesion.value) detener();
  }

  document.addEventListener('keydown', alTeclado);
  window.addEventListener('pagehide', () => {
    if (sesion.value) finalizar(sesion.value);
  });
  onUnmounted(() => {
    document.removeEventListener('keydown', alTeclado);
    if (sesion.value) finalizar(sesion.value);
  });

  return reactive({ activo, estado, alternar });
}
