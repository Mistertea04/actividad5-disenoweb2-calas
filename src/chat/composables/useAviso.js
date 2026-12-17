import { reactive, ref } from 'vue';

// Diálogos de aviso/confirmación compartidos por toda la aplicación.
// Sustituye a los <dialog> creados con DOM imperativo en la versión anterior.
export function useAviso() {
  const actual = ref(null);

  function mostrar(opciones) {
    actual.value = {
      titulo: '',
      mensaje: '',
      comando: '',
      aceptarTexto: 'Cerrar',
      cancelarTexto: null,
      onAceptar: null,
      peligro: false,
      exito: false,
      abierto: true,
      ...opciones,
    };
  }

  // Firma clásica: aviso(titulo, mensaje[, aceptar[, comando]])
  function aviso(titulo, mensaje, aceptar = null, comando = '') {
    mostrar({
      titulo,
      mensaje,
      comando,
      aceptarTexto: aceptar ? 'Sí' : 'Cerrar',
      cancelarTexto: aceptar ? 'No' : null,
      onAceptar: aceptar,
    });
  }

  function cerrar() {
    if (actual.value) actual.value.abierto = false;
  }

  function aceptar() {
    const alAceptar = actual.value?.onAceptar;
    cerrar();
    alAceptar?.();
  }

  return reactive({ actual, mostrar, aviso, cerrar, aceptar });
}
