# Feature 010 - Unit/Integration Testing

## Descripción

Suite completa de tests usando `node:test` y `node:assert`.

## Cobertura

### Auth

- Registro exitoso → 201 + token
- Email duplicado → 409
- Login exitoso → 200 + token
- Credenciales inválidas → 401
- Validación fallida → 400

### Todos (requieren setup con usuario + token)

- Crear todo → 201
- Listar todos paginado → 200 + data array
- Actualizar todo propio → 200
- Actualizar todo ajeno → 403
- Borrar todo propio → 204
- Borrar todo ajeno → 403
- Filtro por status → 200 + filtrado
- Ordenación → 200 + orden correcto

### Rate Limiting

- Exceder límite → 429

## Ejecución

```bash
node --test backend/app.test.js
```
