# Inventario de computación

CRUD de productos de computación (laptops, periféricos, monitores, almacenamiento) con
Vue 3 + Vite. Los datos se guardan en `localStorage` y las sugerencias de compra se calculan
en un backend local con explicaciones de Ollama.

## Funcionalidad

- Listar, buscar y filtrar productos por categoría.
- Crear y editar productos con validación de nombre, categoría, precio, stock, stock mínimo y
  stock objetivo.
- Eliminar productos con confirmación.
- Resumen de productos, unidades y valor total del inventario.
- **Sugerir compras**: pide al backend las reposiciones necesarias, con la cantidad calculada y
  una explicación breve.
- Datos de ejemplo precargados en la primera visita.

## Requisitos

- Node.js 18 o superior (usa `fetch` nativo en el backend).
- Ollama instalado y en ejecución (solo para las explicaciones; las cantidades se muestran
  aunque Ollama no esté disponible).

## Inicio

En tres terminales:

```bash
# 1. Ollama (si no está corriendo ya como servicio)
ollama serve

# 2. Backend en 127.0.0.1:3001
npm run server

# 3. Vue con Vite en http://localhost:5173
npm run dev
```

El modelo debe existir en Ollama:

```bash
ollama pull qwen2.5-coder:1.5b
ollama list
```

El backend llama a `http://127.0.0.1:11434/api/chat` con `stream: false` y el modelo
`qwen2.5-coder:1.5b`. Escucha solo en `127.0.0.1:3001` y Vite redirige `/api` hacia él.

Verificación rápida del backend:

```bash
curl -X POST http://127.0.0.1:3001/api/recomendaciones-compra \
  -H 'Content-Type: application/json' \
  -d '{"productos":[{"id":"1","nombre":"Monitor 27\"","stock":1,"stockMinimo":2,"stockObjetivo":5}]}'
```

## Sugerencias de compra

Cada producto tiene `stockMinimo` y `stockObjetivo`. Si `stock <= stockMinimo`, el backend
recomienda `stockObjetivo - stock`; en caso contrario, 0. Las cantidades se calculan en el
servidor y el modelo solo redacta las explicaciones. Si Ollama falla o no está disponible, la
respuesta incluye las mismas cantidades con explicaciones locales y un aviso.

Los productos guardados antes de este cambio se cargan sin errores: se les asigna un mínimo de
2 y un objetivo igual al mayor entre ese mínimo y su stock actual (editable desde el formulario).

## Comprobación

```bash
npm run build
```
