# Nexo · Inventario de computación con Ollama

Diseño Web II · Actividad 5 · Brian Calas

[Repositorio de la entrega](https://github.com/Mistertea04/actividad5-disenoweb2-calas) · [Informe IMRyD](docs/IMRyD.pdf) · [Ejemplo de exportación](docs/ejemplo.pdf)

![Vista de inicio](docs/inicio.png)

## Interfaz

Las tarjetas de Inicio y el gráfico enlazan con las vistas correspondientes. Pulsa un estado para filtrar el catálogo. En pantallas pequeñas, cada ficha reúne el producto y sus acciones. El botón de la luna o el sol alterna el tema del inventario y del asistente. La preferencia se conserva en el navegador. La fuente Manrope, los iconos de Lucide y las ilustraciones SVG se incluyen en la compilación.

[Modo oscuro](docs/dark.png) · [Vista móvil](docs/movil.png) · [Catálogo](docs/tabla.png)

## Punto de partida

Se amplió el proyecto local inventario-computacion en Vue 3 y se integró la copia proporcionada de [Ollama Chat App](https://github.com/isaaclins/ollama-chat-app), basada en Express y Vue. La primera revisión del historial conserva los componentes originales del inventario. No se indicó un repositorio remoto para ese CRUD. La referencia más cercana de la consigna es la opción B de chat. El código reutilizado conserva [su licencia MIT](LICENSE-ollama-chat).

## Arranque con nginx en el puerto 8080

1. Instala [Ollama](https://ollama.com/download), Node 22 y nginx para Windows. Inicia Ollama desde su aplicación o ejecuta `ollama serve` si el servicio no está activo. En otra consola ejecuta `ollama pull qwen2.5:0.5b` y `ollama list`. Comprueba [los modelos locales](http://127.0.0.1:11434/api/tags). La descarga inicial necesita Internet.
2. En la raíz del proyecto ejecuta `npm ci` y luego `npm start`. Este último compila Vue y ejecuta Express en el puerto 3000. Mantén esa terminal abierta.
3. Copia el archivo nginx-windows.conf del proyecto en la carpeta conf de nginx. Desde la carpeta de nginx ejecuta en PowerShell `.\nginx.exe -t -c conf/nginx-windows.conf` y después `.\nginx.exe -c conf/nginx-windows.conf`. Si ya hay un servicio en 8080, libera el puerto antes de arrancar. Para detener esta instancia usa `.\nginx.exe -s quit -c conf/nginx-windows.conf`.
4. Abre [Nexo](http://127.0.0.1:8080) y comprueba [la API](http://127.0.0.1:8080/api/models). Usa siempre el mismo origen para conservar los datos.

### Alternativa con Docker Compose

Con Docker Desktop en modo Linux y Ollama accesible desde el contenedor, ejecuta `docker compose up -d --build`, comprueba `docker compose ps` y abre el mismo enlace de Nexo. Para detener los contenedores usa `docker compose down`. Compose publica únicamente nginx en 127.0.0.1:8080. No ejecutes dos instancias de nginx sobre el mismo puerto. La dirección predeterminada del servicio local en Docker es http://host.docker.internal:11434. Si Ollama se ejecuta en otro contenedor de la misma red, configura OLLAMA_API en .env con su URL base. No uses servicios de inferencia remota.

### Desarrollo

Tras `npm install`, inicia `npm run server` y en otra terminal `npm run dev`. Vite reenvía /api a Express. Para comprobar el proyecto usa `npm test` y `npm run build`. La variable PORT cambia el puerto de Express y exige ajustar los proxies. OLLAMA_API se configura en el servidor y por defecto usa http://localhost:11434.

## Recorrido funcional

- **Inicio** resume productos, unidades, valor, presupuesto y prioridades. Los importes usan el precio registrado y el símbolo $ del inventario original. El presupuesto es estimativo.
- **Agregar producto** valida los campos y exige objetivo mayor o igual al mínimo. **Productos** ofrece búsqueda, filtros de categoría y estado, edición, eliminación confirmada y entradas o salidas. **Movimientos** conserva los últimos 500 cambios de este navegador.
- **Asistente** se abre con el robot y se mueve al arrastrarlo. El selector permite elegir o añadir un modelo y consultar el progreso de descarga. El perfil automático considera la RAM disponible. Potencia permite ajustar contexto, lote e hilos. Para reproducir la demostración selecciona Qwen 2.5 de 0,5B y pregunta «¿Qué producto está agotado?». Para imágenes usa un modelo compatible como llava-llama3. El dictado depende del navegador y puede utilizar su propio servicio de voz.
- **Sugerir compras** desplaza el robot bajo el botón y abre una burbuja con indicador de espera. Con existencias iguales o inferiores al mínimo, la cantidad es el objetivo menos el saldo, con límite inferior cero. Primero aparecen los agotados. No se crean órdenes ni se modifica el stock automáticamente.
- **Exportar PDF** analiza el inventario completo, incluso con filtros activos, y descarga una instantánea con costos, cantidades, prioridades y notas. La exportación reutiliza el último análisis válido si el inventario y el perfil siguen iguales. Se envían al modelo el resumen y hasta seis prioridades para limitar el consumo. Las demás filas usan la regla local. Si Ollama falla, el informe lo indica y conserva los cálculos.

## Integración y dificultades

El componente Assistant.vue mantiene el chat en una página del mismo origen para aislar sus estilos, diálogos y atajos. Al ocultarlo se mantienen el historial y la gestión de descargas. Al preguntar por agotados, la primera prueba confundió el teclado con el SSD. Se filtraron las existencias en cero antes de enviar el contexto y Qwen identificó el SSD en la segunda prueba. Para consultas generales el contexto prioriza coincidencias con la pregunta y limita las filas según la potencia. src/chat/App.vue envía el prompt, contexto y mensajes recientes con fetch a /api/chat. Express consume la [API nativa de Ollama](https://docs.ollama.com/api/chat) y transmite el texto por fragmentos. Se puede cancelar la generación y se muestran estados de carga, servicio ausente y tiempo agotado.

Para que nginx no retenga los fragmentos se desactivó proxy_buffering. El servidor de compras pide JSON estructurado con temperatura cero, limita las respuestas a códigos de acción y valida cada código según el estado de la referencia. La tabla, la burbuja y el PDF mantienen las cantidades calculadas aunque el texto del modelo sea incorrecto. Para preguntas como «¿Cuál fue la última salida?», «¿Cuándo fue la última entrada?» o «¿Cuál fue el último movimiento?», el chat consulta directamente el historial del navegador. Conserva el saldo posterior a la operación y distingue las bajas por eliminación de las salidas. Para otras consultas sobre movimientos envía a Ollama el total del tipo solicitado y hasta cinco registros recientes. El modelo elige una estrategia general y una acción por producto. La aplicación traduce cada elección a una anotación predefinida para evitar cantidades inventadas. En el chat las respuestas son de texto libre. Las notas son orientativas y deben revisarse. Se conservaron los controles de instalación local, cancelación y descarga del chat. La paleta verde, el encabezado, los iconos, las tarjetas y la vista móvil unifican el diseño.

Los productos y movimientos se guardan en localStorage. No hay sincronización entre equipos ni autenticación. Usa el servicio en un equipo de confianza, ya que el gestor puede descargar y eliminar modelos de Ollama. El historial y los adjuntos pueden ocupar espacio en el navegador. Las descargas requieren acceso al catálogo y al registro de modelos.

![Consulta al asistente](docs/consulta.png)

## ODS 8 · Trabajo decente y crecimiento económico

El cálculo de reposición permite a un comercio estimar el dinero necesario para cubrir faltantes antes de comprometer una compra. La inferencia local evita cargos por consulta y permite trabajar con el catálogo en el propio equipo. Configurar un modelo, interpretar sus resultados y comprobar sus límites desarrolla competencias digitales aplicables a pequeños negocios.
