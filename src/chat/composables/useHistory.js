import { reactive, ref, toRaw } from 'vue';
import { crearId } from '../utils/format.js';

// Historial de conversaciones en IndexedDB (chats y proyectos).
// `ocupado` es una función que indica si hay una generación en curso:
// mientras tanto no se puede cambiar de chat.
export function useHistory({ mensajes, ocupado }) {
  const conversaciones = reactive([]);
  const proyectos = reactive([]);
  const historialListo = ref(false);
  const storageWarning = ref(false);
  const idChatActivo = ref(sessionStorage.getItem('activeChatId'));

  // Diálogo para nombrar/renombrar chats y proyectos.
  const dialogoNombre = reactive({ abierto: false, titulo: '', valor: '' });
  let alGuardarNombre = null;

  const nombreDialogo = ref('');

  let baseHistorial;

  function abrirHistorial() {
    return new Promise((resolve, reject) => {
      const solicitud = indexedDB.open('ollamaHistorial', 1);
      solicitud.onupgradeneeded = () => {
        for (const tabla of ['chats', 'proyectos'])
          solicitud.result.createObjectStore(tabla, { keyPath: 'id' });
      };
      solicitud.onsuccess = () => resolve(solicitud.result);
      solicitud.onerror = () => reject(solicitud.error);
    });
  }

  function leerHistorial(tabla) {
    return new Promise((resolve, reject) => {
      const solicitud = baseHistorial.transaction(tabla).objectStore(tabla).getAll();
      solicitud.onsuccess = () => resolve(solicitud.result);
      solicitud.onerror = () => reject(solicitud.error);
    });
  }

  function falloHistorial() {
    storageWarning.value = true;
  }

  function guardarRegistro(tabla, registro, borrar = false) {
    if (!baseHistorial) return;
    const tx = baseHistorial.transaction(tabla, 'readwrite');
    tx.onabort = falloHistorial;
    const almacen = tx.objectStore(tabla);
    // IndexedDB no puede clonar proxies reactivos de Vue: se guarda el objeto crudo.
    const datos = toRaw(registro);
    if (borrar) almacen.delete(datos.id);
    else almacen.put(datos);
  }

  function guardarChat(chat) {
    guardarRegistro('chats', chat);
  }

  function guardarProyecto(proyecto) {
    guardarRegistro('proyectos', proyecto);
  }

  async function iniciar() {
    const anteriores = JSON.parse(sessionStorage.getItem('chatSessions') || '[]');
    try {
      baseHistorial = await abrirHistorial();
      const [chats, carpetas] = await Promise.all([
        leerHistorial('chats'),
        leerHistorial('proyectos'),
      ]);
      conversaciones.push(...chats);
      proyectos.push(...carpetas);
    } catch {
      falloHistorial();
    }
    const importar = anteriores.filter((c) => !conversaciones.some((chat) => chat.id === c.id));
    conversaciones.push(...importar);
    if (baseHistorial && anteriores.length) {
      const tx = baseHistorial.transaction('chats', 'readwrite');
      tx.onabort = falloHistorial;
      tx.oncomplete = () => sessionStorage.removeItem('chatSessions');
      importar.forEach((c) => tx.objectStore('chats').put(c));
    }
    const recientes = (a, b) => (b.creado || Number(b.id)) - (a.creado || Number(a.id));
    conversaciones.sort(recientes);
    proyectos.sort(recientes);
    historialListo.value = true;
    if (!conversaciones.length) crearChat();
    else abrirChat(obtenerChatActivo() || conversaciones[0]);
  }

  function obtenerChatActivo() {
    return conversaciones.find((chat) => chat.id === idChatActivo.value);
  }

  function abrirChat(chat) {
    if (!chat || ocupado()) return;
    idChatActivo.value = chat.id;
    sessionStorage.setItem('activeChatId', chat.id);
    mensajes.value = chat.messages.map((m) => ({
      content: m.content,
      role: m.role === 'user' ? 'user' : 'bot',
      imageData: m.imageData || null,
      archivo: m.archivo || null,
      generando: false,
    }));
  }

  function crearChat(proyecto = null) {
    if (!historialListo.value || ocupado()) return;
    const chat = {
      id: crearId(),
      creado: Date.now(),
      name: 'Nuevo chat',
      messages: [],
      proyecto,
    };
    conversaciones.unshift(chat);
    guardarChat(chat);
    abrirChat(chat);
  }

  function eliminarChat(chat) {
    if (ocupado() || !confirm('¿Eliminar «' + chat.name + '»?')) return;
    conversaciones.splice(conversaciones.indexOf(chat), 1);
    guardarRegistro('chats', chat, true);
    mensajes.value = [];
    if (!conversaciones.length) crearChat();
    else abrirChat(obtenerChatActivo() || conversaciones[0]);
  }

  function alternarProyecto(proyecto) {
    proyecto.cerrado = !proyecto.cerrado;
    guardarProyecto(proyecto);
  }

  function nuevoChatEnProyecto(proyecto) {
    proyecto.cerrado = false;
    guardarProyecto(proyecto);
    crearChat(proyecto.id);
  }

  function editarNombre(titulo, valor, guardar) {
    dialogoNombre.titulo = titulo;
    dialogoNombre.valor = valor;
    nombreDialogo.value = valor;
    alGuardarNombre = guardar;
    dialogoNombre.abierto = true;
  }

  function crearProyecto() {
    editarNombre('Crear proyecto', '', (name) => {
      const proyecto = { id: crearId(), creado: Date.now(), name };
      proyectos.unshift(proyecto);
      guardarProyecto(proyecto);
    });
  }

  function renombrarChat(chat) {
    editarNombre('Renombrar chat', chat.name, (nombre) => {
      chat.name = nombre;
      chat.manual = true;
      guardarChat(chat);
    });
  }

  function renombrarProyecto(proyecto) {
    editarNombre('Renombrar proyecto', proyecto.name, (nombre) => {
      proyecto.name = nombre;
      guardarProyecto(proyecto);
    });
  }

  function confirmarNombre() {
    const nombre = nombreDialogo.value.trim();
    if (!nombre) return false;
    dialogoNombre.abierto = false;
    alGuardarNombre?.(nombre);
    alGuardarNombre = null;
    return true;
  }

  function cerrarNombre() {
    dialogoNombre.abierto = false;
    alGuardarNombre = null;
  }

  // Un título local evita otra generación y conserva los nombres editados durante la espera.
  function titularPrimerMensaje(chat) {
    if (
      !chat ||
      chat.manual ||
      chat.titulado ||
      chat.messages.length !== 1 ||
      !/^(nuevo chat|chat(?: \d+)?)$/i.test(chat.name)
    )
      return;
    const pregunta = chat.messages[0].content.trim().replace(/\s+/g, ' ');
    const tema =
      pregunta
        .replace(
          /^(?:hola[,! ]+)?[¿¡]?(?:por favor[, ]+)?(?:puedes |podrías |quiero que |necesito que )?/i,
          ''
        )
        .replace(/^(?:explica(?:me|rme)?|explícame|háblame de|cuéntame sobre)\s+/i, '')
        .replace(/[?!.]+$/, '')
        .trim() ||
      pregunta ||
      chat.messages[0].archivo ||
      'Análisis de imagen';
    const breve = tema.length > 56 ? tema.slice(0, 56).replace(/\s+\S*$/, '') + '…' : tema;
    chat.name = breve.charAt(0).toUpperCase() + breve.slice(1);
    chat.titulado = true;
    guardarChat(chat);
  }

  return reactive({
    conversaciones,
    proyectos,
    historialListo,
    storageWarning,
    idChatActivo,
    dialogoNombre,
    nombreDialogo,
    iniciar,
    obtenerChatActivo,
    abrirChat,
    crearChat,
    eliminarChat,
    alternarProyecto,
    nuevoChatEnProyecto,
    crearProyecto,
    renombrarChat,
    renombrarProyecto,
    confirmarNombre,
    cerrarNombre,
    guardarChat,
    titularPrimerMensaje,
  });
}
