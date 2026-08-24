# Plan - Filtering & Sorting

## Archivos a Crear/Modificar

1. `backend/models/todo.js` — Extender `getTodos` con filtros y sort
2. `backend/controllers/todos.js` — Extraer query params en `getAll`
3. `backend/routes/todos.js` — Sin cambios (ya acepta query params)

## Orden de Implementación

1. Extender model con where clauses y orderBy
2. Actualizar controller para pasar filtros
