# Feature 002 - User Login

## Endpoint

```
POST /login
```

## Descripción

Autentica un usuario existente por email y contraseña. Retorna un JWT válido.

## Request

### Body

```json
{
  "email": "juan@example.com",
  "password": "securePassword123"
}
```

### Validación (Zod - validateLogin)

| Campo | Tipo | Requisito | Reglas |
|-------|------|-----------|--------|
| email | string | requerido | formato email válido |
| password | string | requerido | minLength: 8 |

## Response

### 200 OK

```json
{
  "token": "eyJhbGciOiJIUzI1NiIs..."
}
```

### 401 Unauthorized

```json
{
  "error": "Invalid email or password"
}
```

## Reglas de Negocio

1. Se compara el password con `bcrypt.compare`.
2. Se retorna el mismo formato de JWT que en registro.
3. Mensaje genérico de error para no filtrar si el email existe.
