# Feature 005 - Update Todo

## Endpoint

```
PUT /todos/:id
```

## Descripción

Actualiza una tarea existente. Valida que la tarea pertenezca al usuario autenticado.

## Request

### Body (parcial)

```json
{
  "title": "Comprar víveres actualizado",
  "completed": true
}
```

### Validación (Zod - validatePartialTodo)

| Campo | Tipo | Reglas |
|-------|------|--------|
| title | string | minLength: 1, maxLength: 200 (opcional) |
| description | string | maxLength: 1000 (opcional) |
| completed | boolean | (opcional) |

## Response

### 200 OK

```json
{
  "id": 1,
  "title": "Comprar víveres actualizado",
  "description": "Leche, huevos, pan",
  "completed": true,
  "userId": 1,
  "createdAt": "2025-01-15T10:30:00.000Z",
  "updatedAt": "2025-01-15T12:00:00.000Z"
}
```

### 403 Forbidden

```json
{ "error": "Forbidden: you do not own this todo" }
```

### 404 Not Found

```json
{ "error": "Todo not found" }
```
