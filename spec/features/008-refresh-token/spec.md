# Feature 008 - Refresh Token

## Endpoint

```
POST /refresh-token
```

## Descripción

Emite un nuevo access token a partir de un refresh token válido.

## Request

### Body

```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
}
```

## Response

### 200 OK

```json
{
  "token": "nuevo-access-token..."
}
```

### 401 Unauthorized

```json
{ "error": "Invalid or expired refresh token" }
```

## Reglas de Negocio

1. El refresh token se almacena en tabla `RefreshToken` con `expiresAt`.
2. Se valida existencia y expiración.
3. Se retorna un nuevo access token (1h de vida).
4. El refresh token anterior se reutiliza (rotación opcional).
