# Plan - Get Todos (Pagination)

## Archivos a Crear/Modificar

1. `backend/models/todo.js` — Función `getTodos paginada`
2. `backend/controllers/todos.js` — Handler `getAll`
3. `backend/routes/todos.js` — Ruta `GET /todos`

## Orden de Implementación

1. Implementar query paginada en model
2. Implementar controller `getAll`
3. Definir ruta `GET /todos` con middleware auth
