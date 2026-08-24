# Feature 009 - Rate Limiting

## Descripción

Limita la cantidad de peticiones por IP en un ventana de tiempo para prevenir abuso.

## Configuración

| Parámetro | Valor |
|-----------|-------|
| Window | 15 minutos |
| Max requests | 100 por ventana |

## Respuesta al exceder límite

### 429 Too Many Requests

```json
{
  "error": "Too many requests, please try again later"
}
```

## Implementación

- Middleware en `middlewares/rateLimiter.js`
- Almacenamiento en memoria (Map) o Redis en producción
- Aplicado globalmente o por ruta
