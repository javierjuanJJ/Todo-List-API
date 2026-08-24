# Plan - Create Todo

## Archivos a Crear/Modificar

1. `backend/schemas/todos.js` — Schema `validateTodo`
2. `backend/models/todo.js` — Función `createTodo`
3. `backend/controllers/todos.js` — Handler `create`
4. `backend/routes/todos.js` — Ruta `POST /todos`
5. `backend/middlewares/auth.js` — Middleware JWT
6. `backend/app.js` — Montar todos router

## Orden de Implementación

1. Crear middleware de autenticación
2. Crear schema Zod `validateTodo`
3. Implementar model `createTodo`
4. Implementar controller `create`
5. Definir ruta con middlewares auth + Zod
6. Montar en `app.js`
