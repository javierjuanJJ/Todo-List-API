# Feature 004 - Get Todos (Pagination)

## Endpoint

```
GET /todos?page=1&limit=10
```

## Descripción

Lista las tareas del usuario autenticado con paginación.

## Query Parameters

| Param | Tipo | Default | Reglas |
|-------|------|---------|--------|
| page | number | 1 | min: 1 |
| limit | number | 10 | min: 1, max: 100 |

## Response

### 200 OK

```json
{
  "data": [
    {
      "id": 1,
      "title": "Comprar víveres",
      "description": "Leche, huevos, pan",
      "completed": false,
      "userId": 1,
      "createdAt": "2025-01-15T10:30:00.000Z",
      "updatedAt": "2025-01-15T10:30:00.000Z"
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 25
}
```
