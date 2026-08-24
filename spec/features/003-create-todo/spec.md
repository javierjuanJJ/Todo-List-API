# Feature 003 - Create Todo

## Endpoint

```
POST /todos
```

## Descripción

Crea una nueva tarea asociada al usuario autenticado.

## Request

### Headers

```
Authorization: Bearer <token>
Content-Type: application/json
```

### Body

```json
{
  "title": "Comprar víveres",
  "description": "Leche, huevos, pan"
}
```

### Validación (Zod - validateTodo)

| Campo | Tipo | Requisito | Reglas |
|-------|------|-----------|--------|
| title | string | requerido | minLength: 1, maxLength: 200 |
| description | string | opcional | maxLength: 1000 |

## Response

### 201 Created

```json
{
  "id": 1,
  "title": "Comprar víveres",
  "description": "Leche, huevos, pan",
  "completed": false,
  "userId": 1,
  "createdAt": "2025-01-15T10:30:00.000Z",
  "updatedAt": "2025-01-15T10:30:00.000Z"
}
```

### 401 Unauthorized

```json
{ "error": "Unauthorized" }
```

### 400 Bad Request

```json
{
  "error": "Validation failed",
  "details": [...]
}
```
