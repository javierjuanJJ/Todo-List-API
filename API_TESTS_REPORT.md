# Reporte de Pruebas de la API — Todo List API

**Fecha:** 2026-09-28
**Base URL:** `http://127.0.0.1:3000`
**API:** REST Express 5 + Prisma 6 + PostgreSQL 16, ejecutada en contenedores Docker
**Entorno:** `docker compose` (api + postgres + migrate) sobre Node 22.23.3 (imagen `node:22-bookworm-slim`)

> ## Estado: los 7 bugs detectados están ARREGLADOS y verificados
>
> Este documento tiene dos partes:
>
> - **[Parte A](#parte-a-estado-antes-de-los-arreglos)** — el estado original, con los 7 bugs y su evidencia.
> - **[Parte B](#parte-b-estado-tras-los-arreglos)** — el estado actual: **111/111 casos de integración correctos**
>   y **38/38 pruebas unitarias**, con el detalle de cada arreglo y los cambios de comportamiento que introdujo.
>
> Resumen: **22 casos con comportamiento incorrecto → 0**. Pruebas unitarias: **17 → 38** (21 tests nuevos que
> fallan contra el código original, verificado ejecutándolos contra `git HEAD`).

---

## Resumen comparativo

| | Antes | Después |
|---|---|---|
| Casos de integración | 102 | 111 |
| Comportamiento correcto | 86 | **111** |
| Comportamiento incorrecto | 16 | **0** |
| Respuestas 500 | 14 | **0** |
| Pruebas unitarias | 17 (17 pass) | **38 (38 pass)** |
| Bugs abiertos | 7 | **0** |


---

# Parte A — Estado antes de los arreglos

Todo lo que sigue documenta el estado del código en el commit `fff3315` (previo a los arreglos), reproduced sobre
`jjal20021998/todo-list-api@sha256:ae4d6f2d…`. Se conserva como registro de la evidencia que originó cada arreglo.

## A.1. Despliegue verificado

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

## A.2. Endpoints probados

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

## A.3. Matriz completa de pruebas

Leyenda: ✔ comportamiento correcto · ✘ comportamiento incorrecto (bug)

### A.3.1 Health check

| # | Método | Ruta | Caso | Esperado | Real | Estado |
|---|---|---|---|---|---|---|
| 1 | GET | `/health` | sin parámetros | 200 | 200 | ✔ |

```json
{"status":"ok","timestamp":"2026-09-28T12:45:21.235Z"}
```

### A.3.2 `POST /register`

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

### A.3.3 `POST /login`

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

### A.3.4 `POST /refresh-token`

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

### A.3.5 `POST /todos`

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

### A.3.6 `GET /todos` — paginación, filtro y orden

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

### A.3.7 `PUT /todos/:id`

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

### A.3.8 `DELETE /todos/:id`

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

### A.3.9 Rutas inexistentes y métodos no implementados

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

### A.3.10 Rate limiting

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

### A.3.11 Headers, CORS y HEAD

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

### A.3.12 Refresh token: colisión de tokens en el mismo segundo (bug 7)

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

### A.3.13 Pruebas unitarias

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

## A.4. Casos de acierto confirmados (flujo completo)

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

## A.5. Errores inesperados (bugs encontrados)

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

Reproducción completa en la [sección A.3.12](#a312-refresh-token-colisión-de-tokens-en-el-mismo-segundo-bug-7), con la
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

## A.6. Notas

- **Herramientas:** `curl` para los 102 casos HTTP; `node --test` para las 17 pruebas unitarias.
- **Base de URL:** el puerto 3000 se publican en el host vía `docker-compose.yml` (`${API_PORT:-3000}`).
- **La imagen de migraciones es un servicio one-shot**: termina con `Exited (0)` tras aplicar las migraciones, y
  `api` declara `depends_on: migrate: condition: service_completed_successfully`, de modo que la API nunca arranca
  contra un esquema desactualizado.
- **WebSocket / SSE:** no aplica. La API no expone ninguno.
- **OpenAPI/Swagger:** no existe especificación OpenAPI en el repositorio; los endpoints se derivaron de
  `backend/routes/*.js`.
- **Reproductibilidad:** todos los resultados se obtuvieron de `docker compose up` con las imágenes
  `jjal20021998/todo-list-api:latest` y `jjal20021998/todo-list-api-migrate:latest` publicadas en Docker Hub.

---

# Parte B — Estado tras los arreglos

Verificado sobre las imágenes reconstruidas y republicadas:

| Imagen | Digest |
|---|---|
| `jjal20021998/todo-list-api:latest` | `sha256:33726ec77650011f163d88cc23d19faf46f274f259817b4f5f2095f2d16d295e` |
| `jjal20021998/todo-list-api-migrate:latest` | `sha256:08b8a5ec8317657adaa8330f05601a3321ad6e0991a1885d34a2b3b9ab2b11a1` |

## B.1. Cambios en el código

Seis archivos, +68 −25 líneas:

| Archivo | Cambio | Arregla |
|---|---|---|
| `backend/controllers/auth.js` | Añade `jti: crypto.randomUUID()` al payload del refresh token | Bug 7 |
| `backend/routes/todos.js` | Aplica `validateQueryParams` en `GET /` y un `validateParams` nuevo en `PUT`/`DELETE /:id` | Bugs 1, 2, 5, 6 |
| `backend/schemas/todos.js` | Añade el esquema `validateTodoId` (`id` entero ≥ 0) | Bug 2 |
| `backend/controllers/todos.js` | Lee `req.validatedQuery` y `req.validatedParams` en lugar de los valores crudos | Bugs 1, 2, 5, 6 |
| `backend/app.js` | Detecta el `SyntaxError` de `express.json()` y responde 400 | Bug 3 |
| `backend/schemas/auth.js` | `.trim().toLowerCase()` antes de `.email()` en register y login | Bug 4 |
| `backend/app.test.js` | 21 pruebas de regresión nuevas (+ un helper `raw` para JSON roto) | — |

### Un detalle no obvio: por qué el query no se puede validar como el body

El helper original sobrescribía `req.body` con el resultado del parseo. La versión obvia para el query sería
`req.query = result.data`, pero **eso lanza `TypeError` en Express 5**: `req.query` es un accessor sin setter, y los
módulos ES son siempre modo estricto. Comprobado:

```text
queryAssign: THROWS: Cannot set property query of #<IncomingMessage> which has only a getter
paramsAssign: ok
```

Por eso el resultado validado del query se expone en `req.validatedQuery` (y el de los params en
`req.validatedParams`), en lugar de sobrescribir las propiedades de la petición. Queda comentado en el código:

```js
// Express 5 expone req.query como getter sin setter, así que el resultado
// validado se expone en req.validatedQuery en lugar de sobrescribir req.query.
```

### Arreglo del bug 7

```js
function generateRefreshToken(userId) {
  return jwt.sign(
    { userId, jti: crypto.randomUUID() },
    config.refreshTokenSecret,
    { expiresIn: config.refreshTokenExpiresIn },
  );
}
```

El `jti` aleatorio hace que cada refresh token sea único aunque se emitan en el mismo segundo. `findRefreshToken`
sigue buscando por el string completo, así que no requiere más cambios.

## B.2. Verificación de cada bug

| Bug | Antes | Después | Verificado |
|---|---|---|---|
| 7 — colisión de refresh tokens | `200 500 500` | **`200 200 200 200 200`** | 5 logins consecutivos del mismo usuario → 200; 6 tokens almacenados, 6 distintos, sin huecos en la secuencia |
| 1 — query sin validar | 6 casos → 500 | **6 casos → 400** | `sortBy=idd`, `order=up`, `status=archive`, `limit=abc`, `page=abc`, `page=0`, `page=-1`, `page=1.5` |
| 5 — `status` inválido ignorado | 200 con todos los registros | **400** | `?status=archive` |
| 6 — `page`/`limit` fuera de rango | 200 con valores absurdos | **400** | `limit=0`, `limit=-5`, `limit=101`, `limit=99999999` |
| 2 — `:id` no numérico | 500 | **400** | `PUT`/`DELETE /todos/abc`, `/todos/-1`, `/todos/1.5` |
| 3 — JSON malformado | 500 | **400** | `POST /register`, `/login`, `/refresh-token`, `/todos` |
| 4 — email sin normalizar | `ANA@EXAMPLE.COM` → 201 (duplicado) | **409** | `ANA@EXAMPLE.COM`, `ana@EXAMPLE.com` → 409; BD almacena solo minúsculas |

Comprobación de la causa raíz del bug 7 tras el arreglo: los 6 refresh tokens guardados son distintos y los `id`
son correlativos, sin los huecos que dejaba la violación de la restricción `refresh_tokens_token_key`.

## B.3. Sin regresiones

Los comportamientos que ya eran correctos se mantienen:

| Comportamiento | Código antes | Código después |
|---|---|---|
| `GET /todos` sin query | 200 | 200 |
| `GET /todos` con los 5 filtros combinados | 200 | 200 |
| `GET /todos?limit=100` (máximo declarado) | 200 | 200 |
| `GET /todos?page=99` fuera de rango | 200 con `data:[]` | 200 con `data:[]` |
| `GET /todos?status=pending` / `?status=completed` | 200 | 200 |
| `PUT /todos/0` (id bien formado, no existente) | 404 | 404 |
| `PUT`/`DELETE` sin token | 401 | 401 |
| `POST /todos` con `completed` extra | 201, `completed:false` | 201, `completed:false` |
| Rate limit en la petición 101 | 429 | 429 |
| Cabeceras `X-RateLimit-*` | presentes | presentes |

## B.4. Cambios de comportamiento intencionados

Tres respuestas cambian a propósito. Son correcciones, pero rompen clientes que dependieran del valor antiguo:

| Petición | Antes | Ahora | Motivo |
|---|---|---|---|
| `PUT`/`DELETE /todos/-1` | 404 `Todo not found` | **400** `Validation failed` | `-1` no es un identificador válido, así que se rechaza antes de consultar la base de datos |
| `GET /todos?page=1.5` | 200, `page:1` silenciosamente | **400** | Truncado silencioso: el cliente cree que pidió algo que no pidió |
| `POST /register` con `" ana@example.com "` | 400 `Invalid email format` | **409** (o 201 si es libre) | El espacio exterior se recorta en vez de rechazarse, y el email resultante se normaliza |

Los 404 de rutas inexistentes **siguen devolviendo HTML**: no era uno de los 7 bugs, sino una observación de diseño,
y se deja sin tocar. Lo mismo con el rate limiter en memoria y su aplicación a `/health`.

## B.5. Pruebas unitarias

Se añadieron 21 tests de regresión en 4 suites nuevas. Para comprobar que son tests de regresión de verdad y no
tests que pasan siempre, se ejecutaron contra el **código original** extraído con `git archive HEAD`:

```text
# Código con los arreglos
# tests 38
# suites 10
# pass 38
# fail 0

# Código original (git HEAD) con los mismos tests
# tests 38
# suites 10
# pass 17
# fail 21
```

Los 21 fallos del código original se concentran en las 4 suites nuevas: 12 de query params, 5 de path param, 3 de
JSON malformado y 1 de normalización de email. Los 17 tests originales siguen pasando en ambos casos, lo que
confirma que los arreglos no rompieron comportamiento previo.

| Suite | Tests | Qué cubre |
|---|---|---|
| Health Check | 1 | `GET /health` |
| Auth - Validation | 7 | Validación de register, login y refresh-token |
| Todos - Auth Middleware | 6 | 401 en las cuatro rutas de `/todos` |
| Rate Limiter | 1 | Cabeceras `X-RateLimit-*` |
| CORS | 1 | Preflight `OPTIONS` |
| 404 - Unknown Routes | 1 | Ruta inexistente |
| **Regression - Query Params Validation** | **12** | Cada query inválido devuelve 400 con el campo correcto en `details[0].path` |
| **Regression - Path Param Validation** | **5** | `PUT`/`DELETE` con id no entero o negativo → 400 |
| **Regression - Malformed JSON** | **3** | JSON roto → 400 `Invalid JSON body` |
| **Regression - Email Normalization** | **1** | El recorte ocurre antes de validar el formato del email |

Los tests de query params y path param generan un JWT válido con `config.jwtSecret` en lugar de hacer login, así que
**no necesitan base de datos**: el middleware de validación responde 400 antes de que el controlador toque Prisma.
Por eso el bug 7, que sí requiere base de datos, queda cubierto solo por la suite de integración.

## B.6. Suite de integración tras los arreglos

111 casos ejecutados contra el stack limpio (`docker compose down -v` y posterior `up --no-build` desde Docker Hub):

```text
Total casos: 111 | OK: 111 | FAIL: 0
```

| Bloque | Casos | Resultado |
|---|---|---|
| A. Health | 1 | ✔ |
| B. Bug 7: colisión de refresh tokens | 6 | ✔ |
| C. Register | 12 | ✔ |
| D. Bug 4: normalización de email | 7 | ✔ |
| E. Login | 8 | ✔ |
| F. Bug 3: JSON malformado | 4 | ✔ |
| G. Refresh token | 5 | ✔ |
| H. Todos POST | 17 | ✔ |
| I. Bugs 1/5/6: query params | 25 | ✔ |
| J. Bug 2: parámetro `:id` | 21 | ✔ |
| K. Rutas y métodos | 6 | ✔ |
| L. Rate limit | 1 | ✔ |

Nota operativa: la suite supera las 100 peticiones, que es exactamente el límite del rate limiter, así que reinicia
el contenedor de la API en dos puntos del script para resetear el contador en memoria. Sin esos reinicios, los
últimos casos devolverían 429.

## B.7. Notas

- **Herramientas:** `curl` para los 111 casos HTTP; `node --test` para las 38 pruebas unitarias.
- **Reproducir la suite de regresión:** con el stack levantado, ejecutar el script contra `http://127.0.0.1:3000`
  partiendo de una base de datos limpia (`docker compose down -v && docker compose up -d`).
- **Nota sobre datos existentes:** el bug 4 se arregla normalizando en el borde de la API, no con una migración.
  En una base de datos con emails ya duplicados por mayúsculas (`Ana@example.com` y `ana@example.com` coexistiendo)
  haría falta una migración que unifique las cuentas **antes** de desplegar el código nuevo, porque el índice único
  sigue permittingiendo ambas filas. Esta entrega parte de una base de datos nueva, así que no le afecta.
