# Plan - User Registration

## Archivos a Crear/Modificar

1. `backend/schemas/auth.js` — Schema Zod `validateRegister`
2. `backend/models/user.js` — Función `createUser`, `findUserByEmail`
3. `backend/controllers/auth.js` — Handler `register`
4. `backend/routes/auth.js` — Ruta `POST /register` con middleware Zod
5. `backend/app.js` — Montar router de auth

## Dependencias

- `bcrypt` (cifrado de passwords)
- `jsonwebtoken` (generación de JWT)
- `zod` (validación de input)
- `@prisma/client` (capa de datos)

## Orden de Implementación

1. Crear schema Zod `validateRegister`
2. Implementar model `createUser` y `findUserByEmail`
3. Implementar controller `register`
4. Definir ruta con middleware de validación
5. Montar en `app.js`
