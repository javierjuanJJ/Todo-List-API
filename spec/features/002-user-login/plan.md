# Plan - User Login

## Archivos a Crear/Modificar

1. `backend/schemas/auth.js` — Agregar schema `validateLogin`
2. `backend/models/user.js` — Función `findUserByEmail` (ya creada en 001)
3. `backend/controllers/auth.js` — Handler `login`
4. `backend/routes/auth.js` — Ruta `POST /login` con middleware Zod

## Orden de Implementación

1. Agregar schema `validateLogin` al archivo existente
2. Implementar controller `login`
3. Definir ruta `POST /login`
