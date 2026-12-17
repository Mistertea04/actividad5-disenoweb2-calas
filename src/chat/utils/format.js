// Disponible también en HTTP dentro de la red local.
export function crearId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0')
  ).join('');
}

// Formato básico de Markdown y bloques de razonamiento.
export function formatearMensaje(text) {
  if (!text) return '';
  // Escapa el HTML recibido antes de generar las etiquetas admitidas.
  text = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Convierte los bloques <think> en elementos que la preferencia de visibilidad puede ocultar.
  text = text.replace(
    /&lt;think&gt;([\s\S]*?)&lt;\/think&gt;/gi,
    (_m, p1) => `<span class="think">${p1.trim()}</span>`
  );

  // Convierte los asteriscos dobles en negrita.
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Convierte los asteriscos simples en cursiva.
  text = text.replace(/(?<!\*)\*([^*]+?)\*(?!\*)/g, '<em>$1</em>');

  // Conserva los saltos de línea al mostrar la respuesta como HTML.
  text = text.replace(/\n/g, '<br>');

  return text;
}
