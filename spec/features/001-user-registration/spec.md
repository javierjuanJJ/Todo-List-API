# Feature 001 - User Registration

## Endpoint

```
POST /register
```

## Descripción

Permite a un usuario nuevo crear una cuenta con nombre, email y contraseña. La contraseña se cifra con bcrypt antes de persistir. Se retorna un JWT válido para autenticación inmediata.

## Request

### Headers

```
Content-Type: application/json
```

### Body

```json
{
  "name": "Juan Pérez",
  "email": "juan@example.com",
  "password": "securePassword123"
}
```

### Validación (Zod - validateRegister)

| Campo | Tipo | Requisito | Reglas |
|-------|------|-----------|--------|
| name | string | requerido | minLength: 2, maxLength: 100 |
| email | string | requerido | formato email válido |
| password | string | requerido | minLength: 8 |

## Response

### 201 Created

```json
{
  "token": "eyJhbGciOiJIUzI1NiIs..."
}
```

### 400 Bad Request (validación)

```json
{
  "error": "Validation failed",
  "details": [
    { "path": ["email"], "message": "Invalid email" }
  ]
}
```

### 409 Conflict (email duplicado)

```json
{
  "error": "Email already registered"
}
```

## Reglas de Negocio

1. El email debe ser único en la base de datos.
2. La contraseña se cifra con bcrypt (cost factor 10) antes de persistir.
3. El JWT retornado tiene expiración de 1h.
4. Nunca se retorna la contraseña hasheada.

## Criterios de Aceptación

- [ ] Usuario creado con password cifrado en DB
- [ ] Token JWT válido retornado
- [ ] Error 409 si email ya existe
- [ ] Error 400 con detalles de validación Zod
- [ ] Password nunca aparece en respuesta
