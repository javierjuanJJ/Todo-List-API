# Plan - Rate Limiting

## Archivos a Crear/Modificar

1. `backend/middlewares/rateLimiter.js` — Middleware con Map en memoria
2. `backend/app.js` — Aplicar rate limiter globalmente

## Orden de Implementación

1. Implementar middleware con ventana deslizante
2. Montar en app.js
