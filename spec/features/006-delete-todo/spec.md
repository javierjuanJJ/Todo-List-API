# Feature 006 - Delete Todo

## Endpoint

```
DELETE /todos/:id
```

## Descripción

Elimina una tarea. Valida propiedad.

## Response

### 204 No Content

Sin body.

### 403 Forbidden

```json
{ "error": "Forbidden: you do not own this todo" }
```

### 404 Not Found

```json
{ "error": "Todo not found" }
```
