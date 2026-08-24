# Plan - Refresh Token

## Archivos a Crear/Modificar

1. `backend/models/user.js` — Funciones `saveRefreshToken`, `findRefreshToken`, `deleteRefreshToken`
2. `backend/controllers/auth.js` — Handler `refreshToken`
3. `backend/routes/auth.js` — Ruta `POST /refresh-token`
4. `backend/config.js` — Constante `REFRESH_TOKEN_EXPIRY`

## Orden de Implementación

1. Agregar funciones de refresh token al model
2. Implementar controller `refreshToken`
3. Definir ruta
4. Integrar generación de refresh token en registro y login
