# Feature 007 - Filtering & Sorting

## Endpoint

```
GET /todos?status=completed&sortBy=createdAt&order=desc
```

## Query Parameters

| Param | Tipo | Valores | Default |
|-------|------|---------|---------|
| status | string | `completed`, `pending` | (todos) |
| sortBy | string | `createdAt`, `title` | `createdAt` |
| order | string | `asc`, `desc` | `desc` |

## Response

Mismo formato que GET /todos con paginación, pero filtrado y ordenado.
