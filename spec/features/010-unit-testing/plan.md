# Plan - Unit/Integration Testing

## Archivos a Crear/Modificar

1. `backend/app.test.js` — Suite completa de tests

## Enfoque

- Levantar la API en un puerto aleatorio para tests
- Usar `node:test` con `describe` y `it`
- Usar `assert` de `node:assert`
- Setup: crear usuario, obtener token, limpiar DB afterEach
- Tests de integración (HTTP real contra la API)

## Orden de Implementación

1. Crear helper de setup (registro + login)
2. Tests de auth
3. Tests de CRUD
4. Tests de filtering/sorting
5. Tests de rate limiting
