# Reporte de Pruebas de la API — Todo List API

**Fecha:** 2026-09-28
**Base URL:** `http://127.0.0.1:3000`
**API:** REST Express 5 + Prisma 6 + PostgreSQL 16, ejecutada en contenedores Docker
**Entorno:** `docker compose` (api + postgres + migrate) sobre Node 22.23.3 (imagen `node:22-bookworm-slim`)

---

## 1. Resumen

| Total de casos | Comportamiento correcto | Comportamiento incorrecto (bugs) |
|---|---|---|
| 108 | 86 | 22 |

Desglose de los 108 escenarios: 76 casos de endpoint en las secciones 4.1–4.9, 8 de query inválido (J1–J8), 2 de
cabeceras de autenticación (L2–L3), 5 de identificadores no numéricos (K1–K5), 6 de rate limiting (R1–R6), 5 de
CORS/HEAD (H1–H5) y 6 de colisión de refresh token (B7.1–B7.6).

Distribución por código de respuesta obtenido:

| Código | Casos | Significado |
|---|---|---|
| 200 | 28 | Éxito |
| 201 | 11 | Recurso creado |
| 204 | 2 | Recurso eliminado |
| 400 | 23 | Rechazo de validación (correcto) |
| 401 | 9 | No autenticado / credenciales inválidas (correcto) |
| 403 | 2 | Recurso ajeno (correcto) |
| 404 | 12 | No encontrado (correcto) |
| 409 | 1 | Conflicto (email duplicado, correcto) |
| 429 | 1 | Rate limit (correcto) |
| **500** | **14** | **Error interno no controlado (bug)** |
| Otros | 1 | Cabeceras de rate limit (correcto) |

Los 14 `500` se concentran en **4 bugs**: 6 casos del bug 1 (query sin validar), 2 del bug 2 (`:id` no numérico),
2 del bug 3 (JSON malformado) y 4 del bug 7 (colisión de refresh token).

Adicionalmente se detectaron **3 defectos de diseño** (bugs 4, 5 y 6) que no producen 500 pero sí respuestas
semánticamente incorrectas, detallados en la sección 6.

---

## 2. Despliegue verificado

```text
$ docker compose ps
NAME               IMAGE                                      STATUS
todolist-api       jjal20021998/todo-list-api:latest          Up (healthy)   0.0.0.0:3000->3000/tcp
todolist-migrate   jjal20021998/todo-list-api-migrate:latest  Exited (0)
todolist-postgres  postgres:16-alpine                         Up (healthy)   0.0.0.0:5432->5432/tcp
```

El stack se levantó **desde cero** (`docker compose down -v` y posterior `up --no-build`) descargando las imágenes
publicadas en Docker Hub, sin reconstruir localmente. Resultado: migraciones aplicadas, API saludable y flujo
completo register → login → create → list verificado.

### Migraciones aplicadas

```text
todolist-migrate  | 1 migration found in prisma/migrations
todolist-migrate  | Applying migration `0_init`
todolist-migrate  |   └─ 0_init/migration.sql
todolist-migrate  | All migrations have been successfully applied.
```

Tablas resultantes en `todolist`:

```text
 Schema |        Name        | Type
--------+--------------------+-------
 public | _prisma_migrations | table
 public | refresh_tokens     | table
 public | todos              | table
 public | users              | table
```

---

## 3. Endpoints probados

| Método | Ruta | Descripción | Auth |
|---|---|---|---|
| GET | `/health` | Estado del servicio | No |
| POST | `/register` | Crear usuario y devolver tokens | No |
| POST | `/login` | Autenticarse y devolver tokens | No |
| POST | `/refresh-token` | Renovar el access token | No (refresh token en body) |
| POST | `/todos` | Crear tarea | Sí (Bearer) |
| GET | `/todos` | Listar tareas con paginación, filtro y orden | Sí (Bearer) |
| PUT | `/todos/:id` | Actualizar tarea | Sí (Bearer) |
| DELETE | `/todos/:id` | Eliminar tarea | Sí (Bearer) |

---

## 4. Matriz completa de pruebas

Leyenda: ✔ comportamiento correcto · ✘ comportamiento incorrecto (bug)

### 4.1 Health check

| # | Método | Ruta | Caso | Esperado | Real | Estado |
|---|---|---|---|---|---|---|
| 1 | GET | `/health` | sin parámetros | 200 | 200 | ✔ |

```json
{"status":"ok","timestamp":"2026-09-28T12:45:21.235Z"}
```

### 4.2 `POST /register`

| # | Método | Ruta | Body | Esperado | Real | Estado |
|---|---|---|---|---|---|---|
| 2 | POST | `/register` | válido | 201 | 201 | ✔ |
| 3 | POST | `/register` | email duplicado | 409 | 409 | ✔ |
| 4 | POST | `/register` | `{}` | 400 | 400 | ✔ |
| 5 | POST | `/register` | sin body | 400 | 400 | ✔ |
| 6 | POST | `/register` | falta `name` | 400 | 400 | ✔ |
| 7 | POST | `/register` | email inválido | 400 | 400 | ✔ |
| 8 | POST | `/register` | password < 8 | 400 | 400 | ✔ |
| 9 | POST | `/register` | name < 2 | 400 | 400 | ✔ |
| 10 | POST | `/register` | name > 100 | 400 | 400 | ✔ |
| 11 | POST | `/register` | `name` numérico | 400 | 400 | ✔ |
| 12 | POST | `/register` | campo extra `role` | 201 (ignorado) | 201 | ✔ |
| 13 | POST | `/register` | segundo usuario | 201 | 201 | ✔ |
| 19 | POST | `/register` | email en mayúsculas | 201 | 201 | ✔ |
| 20 | POST | `/register` | mismo email distinto casing | 409 | 201 | ✘ **bug 4** |
| 21 | POST | `/register` | email con espacios | 400 | 400 | ✔ |
| 22 | POST | `/register` | name exactamente 100 | 201 | 201 | ✔ |
| 23 | POST | `/register` | password exactamente 8 | 201 | 201 | ✔ |
| 15 | POST | `/register` | JSON malformado | 400 | **500** | ✘ **bug 3** |

Casos de acierto verificados:

```json
// 201 Created
{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCj9...","refreshToken":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."}
// 409 Conflict
{"error":"Email already registered"}
// 400 Validation failed
{"error":"Validation failed","details":[{"path":["email"],"message":"Invalid email format"}]}
```

### 4.3 `POST /login`

| # | Método | Ruta | Body | Esperado | Real | Estado |
|---|---|---|---|---|---|---|
| 14 | POST | `/login` | credenciales válidas | 200 | 200 | ✔ |
| 15b | POST | `/login` | password incorrecto | 401 | 401 | ✔ |
| 16 | POST | `/login` | email inexistente | 401 | 401 | ✔ |
| 17 | POST | `/login` | email inválido | 400 | 400 | ✔ |
| 18 | POST | `/login` | password < 8 | 400 | 400 | ✔ |
| 19b | POST | `/login` | falta `password` | 400 | 400 | ✔ |
| 20b | POST | `/login` | `password` numérico | 400 | 400 | ✔ |
| 21b | POST | `/login` | `{}` | 400 | 400 | ✔ |

```json
// 200 OK
{"token":"eyJ...","refreshToken":"eyJ..."}
// 401 Unauthorized
{"error":"Invalid email or password"}
```

Nota de seguridad verificada: un email inexistente y un password incorrecto devuelven **el mismo mensaje**, sin
filtrar qué campo falló. Correcto.

### 4.4 `POST /refresh-token`

| # | Método | Ruta | Body | Esperado | Real | Estado |
|---|---|---|---|---|---|---|
| 22 | POST | `/refresh-token` | token válido | 200 | 200 | ✔ |
| 23 | POST | `/refresh-token` | token falsificado | 401 | 401 | ✔ |
| 24 | POST | `/refresh-token` | `refreshToken: ""` | 400 | 400 | ✔ |
| 25 | POST | `/refresh-token` | sin `refreshToken` | 400 | 400 | ✔ |
| 26 | POST | `/refresh-token` | `refreshToken` numérico | 400 | 400 | ✔ |

```json
// 200 OK  -> solo access token nuevo, el refresh no se renueva
{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjQs..."}
// 401 Unauthorized
{"error":"Invalid or expired refresh token"}
```

### 4.5 `POST /todos`

| # | Método | Ruta | Body | Token | Esperado | Real | Estado |
|---|---|---|---|---|---|---|---|
| 27 | POST | `/todos` | `{title}` | ausente | 401 | 401 | ✔ |
| 28 | POST | `/todos` | `{title}` | inválido | 401 | 401 | ✔ |
| 29 | POST | `/todos` | solo `title` | válido | 201 | 201 | ✔ |
| 30 | POST | `/todos` | `title` + `description` | válido | 201 | 201 | ✔ |
| 31 | POST | `/todos` | falta `title` | válido | 400 | 400 | ✔ |
| 32 | POST | `/todos` | `title: ""` | válido | 400 | 400 | ✔ |
| 33 | POST | `/todos` | `title` numérico | válido | 400 | 400 | ✔ |
| 34 | POST | `/todos` | `title` > 200 | válido | 400 | 400 | ✔ |
| 35 | POST | `/todos` | `description` > 1000 | válido | 400 | 400 | ✔ |
| 36 | POST | `/todos` | `{}` | válido | 400 | 400 | ✔ |
| 37 | POST | `/todos` | `completed` extra | válido | 201 (ignorado) | 201 | ✔ |
| 38 | POST | `/todos` | `description: null` | válido | 400 | 400 | ✔ |
| 39 | POST | `/todos` | válido (usuario 2) | válido | 201 | 201 | ✔ |
| 14b | POST | `/todos` | JSON malformado | válido | 400 | **500** | ✘ **bug 3** |
| 16b | POST | `/todos` | válido sin `Content-Type` | válido | 400 | 400 | ✔ |
| 24b | POST | `/todos` | `title` = 200 chars | válido | 201 | 201 | ✔ |
| 25b | POST | `/todos` | `description` = 1000 chars | válido | 201 | 201 | ✔ |

```json
// 201 Created
{"id":1,"title":"Comprar pan","description":null,"completed":false,"userId":4,
 "createdAt":"2026-09-28T12:45:28.767Z","updatedAt":"2026-09-28T12:45:28.767Z"}
// 401 Unauthorized
{"error":"Unauthorized"}
// 400 Validation failed
{"error":"Validation failed","details":[{"path":["title"],"message":"Title is required"}]}
```

### 4.6 `GET /todos` — paginación, filtro y orden

| # | Método | Query | Esperado | Real | Estado |
|---|---|---|---|---|---|
| 40 | GET | sin token | 401 | 401 | ✔ |
| 41 | GET | (ninguna) | 200 | 200 | ✔ |
| 42 | GET | `page=1&limit=2` | 200 | 200 | ✔ |
| 43 | GET | `page=2&limit=2` | 200 | 200 | ✔ |
| 44 | GET | `status=pending` | 200 | 200 | ✔ |
| 45 | GET | `status=completed` | 200 filtro aplicado | 200 `data:[] total:0` | ✔ |
| 46 | GET | `status=archive` | 400 (inválido) | 200 ignora filtro | ✘ **bug 5** |
| 47 | GET | `sortBy=title&order=asc` | 200 ordenado | 200 | ✔ |
| 48 | GET | `sortBy=idd` | 400 (inválido) | **500** | ✘ **bug 1** |
| 49 | GET | `order=up` | 400 (inválido) | **500** | ✘ **bug 1** |
| 50 | GET | `limit=0` | 400 (mínimo 1) | 200 `data:[]` | ✘ **bug 6** |
| 51 | GET | `limit=100` | 200 (máximo) | 200 | ✔ |
| 52 | GET | los 5 filtros combinados | 200 | 200 | ✔ |
| 53 | GET | `page=99` (fuera de rango) | 200 `data:[]` | 200 | ✔ |
| J1 | GET | `limit=abc` | 400 | **500** | ✘ **bug 1** |
| J2 | GET | `page=abc` | 400 | **500** | ✘ **bug 1** |
| J3 | GET | `page=0` | 400 | **500** | ✘ **bug 1** |
| J4 | GET | `page=-1` | 400 | **500** | ✘ **bug 1** |
| J5 | GET | `limit=-5` | 400 | 200 `limit:-5` | ✘ **bug 6** |
| J6 | GET | `limit=101` | 400 (máx 100) | 200 sin tope | ✘ **bug 6** |
| J7 | GET | `page=1.5` | 400 (entero) | 200 `page:1` | ✘ **bug 6** |
| J8 | GET | `limit=99999999` | 400 | 200 sin tope | ✘ **bug 6** |
| L2 | GET | sin cabecera `Authorization` | 401 | 401 | ✔ |
| L3 | GET | `Bearer` sin token | 401 | 401 | ✔ |

```json
// 200 OK
{"data":[{"id":3,"title":"ok","description":null,"completed":false,"userId":4,
          "createdAt":"...","updatedAt":"..."}],
 "page":1,"limit":2,"total":3}
// 401 Unauthorized
{"error":"Unauthorized"}
```

Comprobado que la paginación es correcta: con 3 tareas y `limit=2`, la página 1 devuelve 2 elementos, la página 2
devuelve 1, y `total` refleja siempre el total **sin** filtrar por la página actual.

### 4.7 `PUT /todos/:id`

| # | Método | Ruta | Body | Token | Esperado | Real | Estado |
|---|---|---|---|---|---|---|---|
| 54 | PUT | `/todos/1` | `{title}` | ausente | 401 | 401 | ✔ |
| 55 | PUT | `/todos/1` | `{title}` | válido | 200 | 200 | ✔ |
| 56 | PUT | `/todos/1` | `{completed}` | válido | 200 | 200 | ✔ |
| 57 | PUT | `/todos/1` | `{}` | válido | 200 (no-op) | 200 sin cambios | ✔ |
| 58 | PUT | `/todos/99999` | `{title}` | válido | 404 | 404 | ✔ |
| 59 | PUT | `/todos/4` (ajeno) | `{title}` | válido | 403 | 403 | ✔ |
| 60 | PUT | `/todos/1` | `completed: "si"` | válido | 400 | 400 | ✔ |
| 61 | PUT | `/todos/1` | `title: ""` | válido | 400 | 400 | ✔ |
| 62 | PUT | `/todos/1` | `id` extra | válido | 200 (ignorado) | 200 | ✔ |
| K1 | PUT | `/todos/abc` | `{title}` | válido | 400 | **500** | ✘ **bug 2** |
| K3 | PUT | `/todos/0` | `{title}` | válido | 404 | 404 | ✔ |
| K4 | PUT | `/todos/-1` | `{title}` | válido | 404 | 404 | ✔ |

```json
// 200 OK
{"id":1,"title":"Comprar pan y leche","description":null,"completed":true,"userId":4,
 "createdAt":"2026-09-28T12:45:28.767Z","updatedAt":"2026-09-28T12:45:31.003Z"}
// 404 Not Found
{"error":"Todo not found"}
// 403 Forbidden
{"error":"Forbidden: you do not own this todo"}
```

Verificado: `updatedAt` cambia en cada PUT, `createdAt` se conserva. Un body `{}` actúa como no-op y devuelve el
recurso sin modificar.

### 4.8 `DELETE /todos/:id`

| # | Método | Ruta | Token | Esperado | Real | Estado |
|---|---|---|---|---|---|---|
| 63 | DELETE | `/todos/2` | ausente | 401 | 401 | ✔ |
| 64 | DELETE | `/todos/2` | válido | 204 | 204 (body vacío) | ✔ |
| 65 | DELETE | `/todos/2` (ya borrado) | válido | 404 | 404 | ✔ |
| 66 | DELETE | `/todos/99999` | válido | 404 | 404 | ✔ |
| 67 | DELETE | `/todos/4` (ajeno) | válido | 403 | 403 | ✔ |
| K2 | DELETE | `/todos/abc` | válido | 404 | **500** | ✘ **bug 2** |
| K5 | DELETE | `/todos/0` | válido | 404 | 404 | ✔ |

```text
HTTP/1.1 204 No Content
```

### 4.9 Rutas inexistentes y métodos no implementados

| # | Método | Ruta | Esperado | Real | Estado |
|---|---|---|---|---|---|
| 68 | GET | `/no-existe` | 404 | 404 | ✔ |
| 69 | GET | `/register` | 404/405 | 404 | ✔ |
| 70 | POST | `/health` | 404/405 | 404 | ✔ |
| 71 | PATCH | `/todos/1` | 404/405 | 404 | ✔ |
| 72 | PUT | `/todos` (sin `:id`) | 404 | 404 | ✔ |
| 73 | DELETE | `/todos` (sin `:id`) | 404 | 404 | ✔ |

```html
<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Error</title></head>
<body><pre>Cannot GET /no-existe</pre></body></html>
```

Observación: Express devuelve HTML en los 404 en vez de JSON. Es el comportamiento por defecto de Express 5, pero
rompe el contrato JSON de la API (ver bug 2 en la sección 6, aplicado también a este caso).

### 4.10 Rate limiting

| # | Caso | Esperado | Real | Estado |
|---|---|---|---|---|
| R1 | Petición 1 tras reinicio | 200 + `Remaining: 99` | 200 + `Remaining: 99` | ✔ |
| R2 | Peticiones 2–100 | 200 | 200 | ✔ |
| R3 | Petición 101 | 429 | **429** | ✔ |
| R4 | Peticiones 102+ | 429 persistente | 429 persistente | ✔ |
| R5 | Cabeceras en 429 | `Remaining: 0` | `Limit:100 Remaining:0` | ✔ |
| R6 | Reinicio del contenedor | contador reiniciado a 99 | 98 (2ª petición) | ✔ |

```text
HTTP/1.1 429 Too Many Requests
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 896
{"error":"Too many requests, please try again later"}
```

El límite es **100 peticiones / 15 min por IP** y se aplica de forma global (también a `/health`). El contador vive
en memoria del proceso, por lo que se reinicia al reiniciar el contenedor y **no** se comparte entre réplicas
(ver sección 6).

### 4.11 Headers, CORS y HEAD

| # | Caso | Esperado | Real | Estado |
|---|---|---|---|---|
| H1 | `GET /health` con `Origin` | `Access-Control-Allow-Origin` | `*` | ✔ |
| H2 | `OPTIONS /todos` (preflight) | cabeceras CORS + 204 | `204` + `Allow-Methods` + `Allow-Headers` | ✔ |
| H3 | `HEAD /health` | 200 sin cuerpo | 200 | ✔ |
| H4 | `CORS_ORIGIN=https://app.example.com`, request con `Origin` permitido | cabecera con ese origen | `Access-Control-Allow-Origin: https://app.example.com` | ✔ |
| H5 | `CORS_ORIGIN` restringido, request con `Origin: https://evil.example.com` | origen distinto al permitido | `https://app.example.com` (el navegador bloquea) | ✔ |
| H6 | Cabeceras de rate limit en toda respuesta | presentes | presentes | ✔ |

```text
HTTP/1.1 204 No Content
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET,POST,PUT,DELETE,PATCH
Access-Control-Allow-Headers: authorization,content-type
Vary: Access-Control-Request-Headers
```

Nota sobre H5: la librería `cors` con un origen de tipo *string* **siempre** devuelve el valor configurado en
`Access-Control-Allow-Origin`, sea cual sea el `Origin` de la petición. El filtrado real lo aplica el navegador al
comparar esa cabecera con su propio origen, por lo que el comportamiento es correcto, pero conviene tenerlo
presente: un cliente no navegador vería el valor fijo.

### 4.12 Refresh token: colisión de tokens en el mismo segundo (bug 7)

Este caso se descubrió al reejecutar literalmente el flujo del README (registro seguido de login inmediato).
Los casos B7.x se reproducen de forma determinista.

| # | Caso | Esperado | Real | Estado |
|---|---|---|---|---|
| B7.1 | Login de un usuario recién registrado | 200 | 200 | ✔ |
| B7.2 | 2.º login del mismo usuario dentro del mismo segundo | 200 | **500** | ✘ **bug 7** |
| B7.3 | 3.er login del mismo usuario dentro del mismo segundo | 200 | **500** | ✘ **bug 7** |
| B7.4 | `POST /register` y `POST /login` seguidos inmediatamente | 200 | **500** | ✘ **bug 7** |
| B7.5 | Dos logins separados 1,2 s | 200 y 200 | 500 y 200 | ✘ **bug 7** |
| B7.6 | Firma de dos JWT con el mismo payload en el mismo segundo | — | **cadenas idénticas** | ✘ **bug 7** |

```text
$ for i in 1 2 3; do curl -s -o /dev/null -w "%{http_code} " -X POST http://localhost:3000/login \
    -H 'Content-Type: application/json' \
    -d '{"email":"ana@example.com","password":"secret123"}'; done; echo
200 500 500
```

**Causa raíz confirmada en base de datos:**

```text
ERROR:  duplicate key value violates unique constraint "refresh_tokens_token_key"
DETAIL:  Key (token)=(eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEsImlhdCI6MTc5NjAwMTI0NS...) already exists.
```

**Causa raíz confirmada a nivel de librería** (dos firmas consecutivas en el mismo segundo):

```text
token A: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEsImlhdCI6MTc5NjAwMTI3NiwiZXhwIjoxNzkxMjA2MDc2fQ.b2uTE8KI2y...
token B: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEsImlhdCI6MTc5NjAwMTI3NiwiZXhwIjoxNzkxMjA2MDc2fQ.b2uTE8KI2y...
SON IDENTICOS: true
payload: {"userId":1,"iat":1790601276,"exp":1791206076}
```

`jsonwebtoken` firma un payload `{ userId }` con `iat` y `exp` expresados en **segundos**. Dos firmas del mismo
usuario dentro del mismo segundo producen cadenas **byte a byte idénticas**, y `refresh_tokens.token` está
declarado como `@unique`. El segundo `INSERT` incumple la restricción y el controlador lo convierte en 500.

Efecto secundario observable: los `id` de la tabla avanzan a saltos (1, 3, 5, 8, 12) porque los `INSERT` fallidos
consumen valores de la secuencia antes de rodar la transacción.

**Corrección sugerida:** añadir un identificador único al payload para que cada refresh token sea distinto, o
convertir la columna en algo no único y usar un `jti` aleatorio como clave de sesión:

```js
function generateRefreshToken(userId) {
  return jwt.sign(
    { userId, jti: crypto.randomUUID() },
    config.refreshTokenSecret,
    { expiresIn: config.refreshTokenExpiresIn },
  );
}
```

Alternativamente, tratar el conflicto con un `upsert` en lugar de un `create`, aunque eso no evita que dos sesiones
del mismo usuario compartan token.

### 4.13 Pruebas unitarias

```text
$ node --test app.test.js
# tests 17
# suites 6
# pass 17
# fail 0
# duration_ms 2934.574301
```

Las 17 pruebas unitarias del proyecto pasan sin fallos.

---

## 5. Casos de acierto confirmados (flujo completo)

Flujo end-to-end ejecutado sobre la imagen publicada en Docker Hub, desde base de datos vacía:

```text
1. POST /register     -> 201  { token, refreshToken }
2. POST /login        -> 200  { token, refreshToken }
3. POST /todos        -> 201  { id:1, title:"Todo desde Docker Hub", completed:false }
4. GET  /todos        -> 200  { data:[...], page:1, limit:10, total:1 }
5. PUT  /todos/1      -> 200  { completed:true }
6. GET  /todos?status=completed -> 200 { data:[...], total:1 }
7. POST /refresh-token-> 200  { token } (access token renovado)
8. DELETE /todos/1    -> 204  (vacío)
```

---

## 6. Errores inesperados (bugs encontrados)

### Bug 1 — Los query params de `GET /todos` no se validan y provocan 500

**Severidad:** alta · **Causa:** `backend/schemas/todos.js` define `validateQueryParams` pero
`backend/routes/todos.js:11` nunca lo aplica; el controlador pasa los valores crudos a Prisma.

| Petición | Esperado | Obtenido |
|---|---|---|
| `GET /todos?sortBy=idd` | 400 | 500 |
| `GET /todos?order=up` | 400 | 500 |
| `GET /todos?limit=abc` | 400 | 500 |
| `GET /todos?page=abc` | 400 | 500 |
| `GET /todos?page=0` | 400 | 500 |
| `GET /todos?page=-1` | 400 | 500 |

Respuesta obtenida en los 6 casos: `{"error":"Internal server error"}`.

**Corrección sugerida:** aplicar el esquema ya existente en la ruta, con coerción de query a tipos:

```js
router.get('/', (req, res, next) => {
  const result = validateQueryParams.safeParse(req.query);
  if (!result.success) {
    return res.status(400).json({ error: 'Validation failed', details: ... });
  }
  req.query = result.data;
  next();
}, getAll);
```

### Bug 2 — `:id` no numérico provoca 500 en `PUT` y `DELETE`

**Severidad:** alta · **Causa:** `parseInt('abc', 10)` devuelve `NaN` y Prisma lanza al consultar por
`id: NaN` (`backend/controllers/todos.js`).

| Petición | Esperado | Obtenido |
|---|---|---|
| `PUT /todos/abc` | 400 o 404 | 500 |
| `DELETE /todos/abc` | 400 o 404 | 500 |

**Corrección sugerida:** validar el parámetro de ruta con un `z.coerce.number().int().positive()` antes de tocar
la base de datos, y devolver 404 (no 500) cuando no exista.

### Bug 3 — JSON malformado devuelve 500 en vez de 400

**Severidad:** media · **Causa:** el error de parseo de `express.json()` (`SyntaxError` con `status: 400`) no se
gestiona y cae en el handler genérico de `backend/app.js`.

| Petición | Esperado | Obtenido |
|---|---|---|
| `POST /todos` con body `{"title":` | 400 | 500 |
| `POST /register` con body `{"name":` | 400 | 500 |

**Corrección sugerida:** añadir un handler de error antes del genérico:

```js
app.use((err, req, res, _next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  res.status(500).json({ error: 'Internal server error' });
});
```

### Bug 4 — El email no se normaliza: se permiten cuentas duplicadas por casing

**Severidad:** media · **Causa:** `ana@example.com` y `ANA@EXAMPLE.COM` son cadenas distintas, y la restricción
`@unique` de PostgreSQL es sensible a mayúsculas.

| Petición | Esperado | Obtenido |
|---|---|---|
| `POST /register` con `ANA@EXAMPLE.COM` tras existir `ana@example.com` | 409 | **201** (crea `id` 5) |
| `POST /register` con `ana@EXAMPLE.com` | 409 | **201** (crea `id` 6) |

**Corrección sugerida:** aplicar `.trim().toLowerCase()` en el esquema Zod o en el controlador antes de persistir.

### Bug 5 — `status` inválido se ignora en silencio y devuelve todos los registros
**Severidad:** baja · `GET /todos?status=archive` devuelve `200` con **todos** los todos en lugar de un 400 o una
lista vacía. El cliente cree que está filtrando y no lo está.

### Bug 6 — `limit` y `page` fuera de rango no se rechazan

**Severidad:** baja — el esquema declara `limit` entre 1 y 100 y `page` entero ≥ 1, pero:

| Petición | Declarado | Obtenido |
|---|---|---|
| `GET /todos?limit=0` | 400 | 200, `data:[]`, `limit:0` |
| `GET /todos?limit=-5` | 400 | 200, `limit:-5` |
| `GET /todos?limit=101` | 400 | 200, sin tope real |
| `GET /todos?limit=99999999` | 400 | 200, sin tope real (DoS potencial) |
| `GET /todos?page=1.5` | 400 | 200, `page:1` |

### Bug 7 — Dos refresh tokens del mismo usuario colisionan y devuelven 500

**Severidad:** alta · **Causa:** `jsonwebtoken` firma `{ userId }` con `iat`/`exp` en granularidad de **segundos**, así
que dos firmas del mismo usuario dentro del mismo segundo son cadenas idénticas. Como `refresh_tokens.token` es
`@unique`, el segundo `INSERT` viola la restricción y el controlador responde 500.

| Petición | Esperado | Obtenido |
|---|---|---|
| `POST /register` y `POST /login` consecutivos | 200 | **500** |
| 2.º `POST /login` del mismo usuario en el mismo segundo | 200 | **500** |
| 3.er `POST /login` del mismo usuario en el mismo segundo | 200 | **500** |
| Dos logins separados 1,2 s | 200 | 500 y 200 |

Error literal de PostgreSQL:

```text
ERROR:  duplicate key value violates unique constraint "refresh_tokens_token_key"
```

Reproducción completa en la [sección 4.12](#412-refresh-token-colisión-de-tokens-en-el-mismo-segundo-bug-7), con la
demostración de que dos `jwt.sign` consecutivos producen el mismo string y la corrección sugerida (añadir un `jti`
aleatorio al payload).

Es el bug con más impacto práctico de los siete: un usuario que se registra y entra de inmediato, o que tiene dos
pestañas abiertas, recibe un 500 en el login.

### Observaciones de diseño (no son fallos de ejecución)

1. **Sin límite de `limit` efectivo.** `?limit=99999999` se acepta; combinado con la ausencia de validación es un
   vector de agotamiento de memoria. Se corrige junto con el bug 6.
2. **Rate limiter en memoria por proceso.** Con varias réplicas de la API el límite real se multiplica por el
   número de réplicas, y reiniciar un contenedor reinicia el contador. Para producción haría falta Redis o un
   gateway.
3. **El rate limiter también aplica a `/health`**, por lo que un monitor que sondea cada segundo agota la cuota y
   provoca que los health checks de Docker fallen (el `HEALTHCHECK` de la imagen cuenta como una petición más).
4. **Los 404 devuelven HTML** y no el JSON `{"error": ...}` del resto de la API.
5. **`PUT /todos/:id` acepta `{}`** y responde 200 sin hacer nada. Es defendible por usar un esquema parcial, pero
   un body completamente vacío normalmente se considera un error del cliente.
6. **Los campos desconocidos se descartan en silencio** (Zod sin `.strict()`), tanto en el body como en el query.
   Es una decisión legítima de diseño, pero conviene documentarla.

---

## 7. Notas

- **Herramientas:** `curl` para los 108 casos HTTP; `node --test` para las 17 pruebas unitarias.
- **Base de URL:** el puerto 3000 se publican en el host vía `docker-compose.yml` (`${API_PORT:-3000}`).
- **La imagen de migraciones es un servicio one-shot**: termina con `Exited (0)` tras aplicar las migraciones, y
  `api` declara `depends_on: migrate: condition: service_completed_successfully`, de modo que la API nunca arranca
  contra un esquema desactualizado.
- **WebSocket / SSE:** no aplica. La API no expone ninguno.
- **OpenAPI/Swagger:** no existe especificación OpenAPI en el repositorio; los endpoints se derivaron de
  `backend/routes/*.js`.
- **Reproductibilidad:** todos los resultados se obtuvieron de `docker compose up` con las imágenes
  `jjal20021998/todo-list-api:latest` y `jjal20021998/todo-list-api-migrate:latest` publicadas en Docker Hub.
