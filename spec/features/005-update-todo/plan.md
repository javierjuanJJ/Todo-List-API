# Plan - Update Todo

## Archivos a Crear/Modificar

1. `backend/schemas/todos.js` — Agregar `validatePartialTodo`
2. `backend/models/todo.js` — Funciones `getTodoById`, `updateTodo`
3. `backend/controllers/todos.js` — Handler `update`
4. `backend/routes/todos.js` — Ruta `PUT /todos/:id`

## Orden de Implementación

1. Agregar schema `validatePartialTodo`
2. Implementar model `getTodoById` y `updateTodo`
3. Implementar controller `update` con verificación de propiedad
4. Definir ruta
