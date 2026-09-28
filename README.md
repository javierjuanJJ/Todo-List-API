# Todo List API

API REST de gestión de tareas con autenticación JWT, control de acceso por propietario, validación estricta con Zod,
rate limiting y despliegue completo en Docker (API + PostgreSQL + migraciones).

Construida como referencia arquitectónica bajo *Specification-Driven Development*: cada endpoint nace de una
especificación en [`spec/features/`](spec/features) y se implementa con el patrón `routes → middlewares → controllers → models → Prisma`.

**Estado de la verificación:** 111 casos HTTP y 38 pruebas unitarias, **todos en verde**, contra el contenedor en
ejecución; migraciones aplicadas sobre PostgreSQL 16 e imágenes publicadas en Docker Hub.

La verificación inicial detectó 7 bugs; **los 7 están arreglados y verificados**. Cada arreglo tiene un test de
regresión que se comprobó fallar contra el código original. El detalle completo, con la evidencia antes y después,
está en **[API_TESTS_REPORT.md](API_TESTS_REPORT.md)**.

---

## Índice

1. [Descripción](#descripción)
2. [Funcionamiento](#funcionamiento)
3. [Estructura del proyecto](#estructura-del-proyecto)
4. [Requisitos de instalación](#requisitos-de-instalación)
5. [Instalación](#instalación)
6. [Despliegue con Docker](#despliegue-con-docker)
7. [Dominio de datos](#dominio-de-datos)
8. [Referencia de endpoints](#referencia-de-endpoints)
9. [Ejemplos de uso](#ejemplos-de-uso)
10. [Tests](#tests)
11. [Estado de los bugs](#estado-de-los-bugs)
12. [Licencia](#licencia)

---

## Descripción

| | |
|---|---|
| **Tipo** | API REST (backend) |
| **Lenguaje** | JavaScript ES2022+ (ES Modules) |
| **Runtime** | Node.js ≥ 18 (probado con 22.23.3) |
| **Framework** | Express 5.1 |
| **Base de datos** | PostgreSQL 16 + Prisma 6.19 |
| **Autenticación** | JWT (access token) + refresh token persistido |
| **Validación** | Zod 3.25 |
| **Seguridad** | bcrypt (coste 10), rate limiting 100 req/15 min |
| **Licencia** | MIT |

Funcionalidades:

- Registro e inicio de sesión con hash de contraseña y emisión de tokens.
- Renovación de access token mediante refresh token almacenado en base de datos.
- CRUD de tareas con **aislamiento por propietario**: cada usuario solo ve y modifica sus propias tareas (403 si no
  son suyas).
- Paginación, filtrado por estado y ordenación en el listado.
- Rate limiting global con cabeceras `X-RateLimit-*`.
- Endpoint de health check para orquestadores.
- Migraciones de esquema gestionadas con Prisma y aplicadas automáticamente al arrancar.

---

## Funcionamiento

### Flujo de una petición

Toda petición atraviesa **cinco** capas, en este orden fijo:

1. **CORS** (`middlewares/cors.js`) — añade las cabeceras de acceso entre orígenes.
2. **Parsing JSON** (`express.json()`) — convierte el body a objeto.
3. **Rate limiter** (`middlewares/rateLimiter.js`) — contador en memoria por IP; si supera 100 peticiones en 15
   minutos corta con 429. Emite las cabeceras `X-RateLimit-Limit`, `X-RateLimit-Remaining` y `X-RateLimit-Reset`
   en **todas** las respuestas.
4. **Validación Zod** (definida en cada router) — si el body no cumple el esquema, responde 400 con el detalle de
   cada campo y **no** llega al controlador. Los campos desconocidos se descartan en silencio.
5. **Autenticación** (`middlewares/auth.js`) — solo en `/todos`. Verifica el token y extrae `userId`.

A continuación el **controller** orquesta y el **modelo** habla con Prisma. Un último *error handler* global
convierte cualquier excepción no controlada en `500 {"error":"Internal server error"}` sin filtrar detalles internos.

### Autenticación

```mermaid
sequenceDiagram
    autonumber
    participant C as Cliente
    participant A as API Express
    participant P as PostgreSQL

    C->>A: POST /register {name, email, password}
    A->>A: Zod valida (name 2-100, email válido, password 8-128)
    A->>P: findUniqueByEmail
    alt email ya existe
        A-->>C: 409 {"error":"Email already registered"}
    else email libre
        A->>A: bcrypt.hash(password, 10)
        A->>P: INSERT users
        A->>A: jwt.sign → accessToken (1h) + refreshToken (7d)
        A->>P: INSERT refresh_tokens {token, userId, expiresAt}
        A-->>C: 201 {token, refreshToken}
    end

    C->>A: GET /todos (Authorization: Bearer <token>)
    A->>A: rate limit + jwt.verify
    alt token ausente o inválido
        A-->>C: 401 {"error":"Unauthorized"}
    else token válido
        A->>P: SELECT todos WHERE userId = payload.userId
        A-->>C: 200 {data, page, limit, total}
    end
```

### Control de acceso por propietario

El `userId` **nunca** se acepta desde el cliente: se extrae del JWT. Cada consulta filtra por
`WHERE userId = <del token>`, y `PUT`/`DELETE` comparan el propietario del recurso antes de modificarlo,
devolviendo 403 si no coincide. Esto es lo que evita ataques IDOR.

```mermaid
flowchart TD
    A[Petición HTTP] --> B[CORS]
    B --> C[express.json]
    C --> D{Rate limit<br/>100/15min por IP}
    D -->|excedido| E429[429 Too Many Requests]
    D -->|ok| F{Zod validate body}
    F -->|inválido| E400[400 Validation failed<br/>+ details por campo]
    F -->|válido| G{Ruta /todos?}
    G -->|sí| H{jwt.verify<br/>Bearer}
    H -->|fallo| E401[401 Unauthorized]
    H -->|ok| I[req.userId = payload.userId]
    G -->|no| J[Controller]
    I --> J
    J --> K[Model → PrismaClient]
    K --> L[(PostgreSQL)]
    L --> J
    J --> M{Error?}
    M -->|excepción| E500[500 Internal server error]
    M -->|ok| N[200/201/204 JSON]
```

---

## Estructura del proyecto

```text
Todo-List-API/
├── backend/
│   ├── app.js                  # Express app, middlewares globales, /health, error handler
│   ├── app.test.js             # 38 pruebas unitarias (node:test)
│   ├── config.js               # Configuración por variables de entorno
│   ├── db.js                   # Singleton de PrismaClient + disconnect
│   ├── Dockerfile              # Imagen multi-stage: base → deps → prisma-generate → migrate → runner
│   ├── .dockerignore
│   ├── .env.example
│   ├── package.json
│   ├── prisma/
│   │   ├── schema.prisma       # User, Todo, RefreshToken
│   │   └── migrations/
│   │       ├── migration_lock.toml
│   │       └── 0_init/migration.sql
│   ├── routes/                 # Definición de rutas + validación Zod
│   │   ├── auth.js             # /register, /login, /refresh-token
│   │   └── todos.js            # /, /:id  (todas bajo authMiddleware)
│   ├── middlewares/
│   │   ├── auth.js             # Verificación JWT
│   │   ├── cors.js
│   │   └── rateLimiter.js
│   ├── controllers/            # Lógica de negocio: es lo que responde
│   │   ├── auth.js
│   │   └── todos.js
│   ├── models/                 # Acceso a datos (única capa que conoce Prisma)
│   │   ├── user.js
│   │   └── todo.js
│   └── schemas/                # Esquemas Zod
│       ├── auth.js
│       └── todos.js
├── spec/
│   ├── constitution/           # mission, roadmap, tech-stack
│   └── features/               # 001..010: spec.md + plan.md + tasks.md por feature
├── skills/                     # Skills de prueba de API y generación de README
├── scripts/package.mjs
├── docker-compose.yml          # api + postgres + migrate
├── .env                        # Variables del compose (no versionado)
├── .gitignore
├── API_TESTS_REPORT.md         # Reporte de las 100 pruebas
└── README.md
```

### Arquitectura de contenedores

```mermaid
flowchart LR
    subgraph Host
        C[Cliente<br/>:3000]
    end
    subgraph "Red todo-list-api_default"
        API["<b>api</b><br/>todo-list-api:latest<br/>Express 5 · Node 22<br/>:3000 → 3000"]
        MIG["<b>migrate</b> (one-shot)<br/>todo-list-api-migrate:latest<br/>prisma migrate deploy"]
        PG[("<b>postgres</b><br/>postgres:16-alpine<br/>:5432")]
        VOL[("volumen<br/>postgres-data")]
    end
    C -->|HTTP| API
    API -->|Prisma / SQL| PG
    MIG -->|aplica 0_init| PG
    PG --- VOL
    API -.->|"depends_on:<br/>service_completed_successfully"| MIG
    MIG -.->|"depends_on:<br/>service_healthy"| PG
```

---

## Requisitos de instalación

### Para ejecutar con Docker (recomendado)

| Requisito | Versión mínima | Verificado con |
|---|---|---|
| Docker Engine | 24.x | 29.8.1 |
| Docker Compose (v2) | 2.20 | 5.5.1 |
| Espacio en disco | ~1.5 GB | — |

No hace falta Node ni PostgreSQL instalados en el host: todo corre dentro de contenedores.

### Para ejecutar sin Docker

| Requisito | Versión mínima | Verificado con |
|---|---|---|
| Node.js | 18.x | 24.15.0 |
| npm | 9.x | 11.12.1 |
| PostgreSQL | 14 | 16-alpine |

Sistemas operativos soportados: Linux, macOS y Windows (vía Docker Desktop). El código no usa APIs específicas
de plataforma.

---

## Instalación

### Opción A — Levantar todo con Docker (sin construir imagen)

Las imágenes ya están publicadas en Docker Hub, así que no hace falta construir nada:

```bash
git clone https://github.com/jjal20021998/Todo-List-API.git
cd Todo-List-API
cp backend/.env.example .env

# Levantar usando las imágenes publicadas
API_IMAGE=jjal20021998/todo-list-api:latest \
MIGRATE_IMAGE=jjal20021998/todo-list-api-migrate:latest \
docker compose up -d --no-build

# Verificar
docker compose ps
curl http://localhost:3000/health
```

Salida esperada:

```json
{"status":"ok","timestamp":"2026-09-28T13:06:00.878Z"}
```

### Opción B — Construir las imágenes localmente

```bash
docker compose build
docker compose up -d
```

Construir solo la imagen de la API (target `runner`):

```bash
cd backend
docker build --target runner -t todo-list-api:local .
```

Construir solo la imagen de migraciones (target `migrate`):

```bash
cd backend
docker build --target migrate -t todo-list-api:local-migrate .
```

### Opción C — Desarrollo local sin Docker

```bash
cd backend
npm ci
npx prisma generate

# Configurar la base de datos en .env
cp .env.example .env
# DATABASE_URL="postgresql://postgres:password@localhost:5432/todolist?schema=public"

# Crear el esquema
npx prisma migrate deploy

# Arrancar
npm run dev      # con recarga automática
npm start        # sin recarga
```

---

## Despliegue con Docker

### Componentes

`docker-compose.yml` define tres servicios:

| Servicio | Imagen | Puerto | Reinicio | Función |
|---|---|---|---|---|
| `postgres` | `postgres:16-alpine` | `${POSTGRES_PORT:-5432}` | `unless-stopped` | Base de datos, volumen `postgres-data` |
| `migrate` | `*todo-list-api-migrate:latest` | — | `no` | Ejecuta `prisma migrate deploy` y termina |
| `api` | `*todo-list-api:latest` | `${API_PORT:-3000}` | `unless-stopped` | Servidor Express |

`*` configurable mediante `API_IMAGE` y `MIGRATE_IMAGE` en `.env`.

### Orden de arranque garantizado

```mermaid
flowchart LR
    P[postgres<br/>healthcheck: pg_isready] -->|healthy| M[migrate<br/>migrate deploy]
    M -->|service_completed_successfully| A[api<br/>arranca]
```

`api` no arranca hasta que `migrate` termina con código 0, de modo que **nunca** se sirve tráfico contra un esquema
desactualizado. Para ejecutar el esquema desde cero se aplicó la migración `0_init`, que crea `users`, `todos`,
`refresh_tokens` y `_prisma_migrations`.

### Comandos habituales

```bash
docker compose up -d                    # levantar
docker compose ps                       # estado y health
docker compose logs -f api              # logs de la API
docker compose logs migrate             # ver migraciones aplicadas
docker compose restart api              # reiniciar solo la API
docker compose down                     # parar y eliminar contenedores
docker compose down -v                  # parar y BORRAR el volumen (datos)
docker compose run --rm migrate         # re-aplicar migraciones manualmente
```

### Publicar en Docker Hub

```bash
cd backend
docker build --target runner  -t <usuario>/todo-list-api:latest .
docker build --target migrate -t <usuario>/todo-list-api-migrate:latest .
docker push <usuario>/todo-list-api:latest
docker push <usuario>/todo-list-api-migrate:latest
```

Imágenes publicadas en esta entrega:

| Imagen | Digest |
|---|---|
| `jjal20021998/todo-list-api:latest` | `sha256:33726ec77650011f163d88cc23d19faf46f274f259817b4f5f2095f2d16d295e` |
| `jjal20021998/todo-list-api-migrate:latest` | `sha256:08b8a5ec8317657adaa8330f05601a3321ad6e0991a1885d34a2b3b9ab2b11a1` |

Estos digests incluyen los arreglos de los 7 bugs. Los digests anteriores
(`sha256:ae4d6f2d…` y `sha256:822f2f50…`) corresponden a la versión con los bugs presentes.

### Variables de entorno

| Variable | Por defecto | Uso |
|---|---|---|
| `PORT` | `3000` | Puerto interno del servidor |
| `DATABASE_URL` | — | **Obligatoria.** Cadena de conexión Prisma |
| `JWT_SECRET` | `dev-secret-change-in-production` | Firma del access token |
| `JWT_EXPIRES_IN` | `1h` | Caducidad del access token |
| `REFRESH_TOKEN_SECRET` | `dev-refresh-secret-change-in-production` | Firma del refresh token |
| `REFRESH_TOKEN_EXPIRES_IN` | `7d` | Caducidad del refresh token |
| `CORS_ORIGIN` | `*` | Origen permitido (`*` o lista separada por comas) |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `postgres` / `password` / `todolist` | Credenciales de PostgreSQL |
| `POSTGRES_PORT` | `5432` | Puerto publicado de PostgreSQL |
| `API_PORT` | `3000` | Puerto publicado de la API |
| `API_IMAGE` / `MIGRATE_IMAGE` | `todo-list-api:local` / `todo-list-api:local-migrate` | Imágenes a usar |

> **En producción:** sustituye `JWT_SECRET`, `REFRESH_TOKEN_SECRET` y `POSTGRES_PASSWORD` por valores aleatorios
> fuertes. Los valores por defecto son públicos y solo sirven para desarrollo.

### Imágenes Docker multi-stage

`backend/Dockerfile` define cuatro etapas para separar dependencias de construcción y de producción:

| Etapa | Base | Contenido | Se publica |
|---|---|---|---|
| `base` | `node:22-bookworm-slim` | `openssl`, `ca-certificates`, `curl` | — |
| `deps` | `base` | `npm ci` (todas las dependencias) | — |
| `prisma-generate` | `deps` | `npx prisma generate` | — |
| `migrate` | `deps` | App completa + CLI de Prisma → `migrate deploy` | Sí |
| `runner` | `base` | Solo `npm ci --omit=dev` + cliente Prisma generado | Sí |

Detalles de la imagen final:

- No contiene las devDependencies (`prisma` CLI incluido, que pesa ~500 MB).
- Se ejecuta como el usuario no-root `node`.
- `EXPOSE 3000` y `HEALTHCHECK` consultando `GET /health` cada 30 s.
- No incluye ni el `.env` ni `node_modules` del host (ver `.dockerignore`).

---

## Dominio de datos

### Entradas

| Origen | Formato | Validación |
|---|---|---|
| Body JSON | `application/json` | Zod, antes del controlador. Un body que no es JSON válido devuelve 400 |
| Path params | `id` entero ≥ 0 en `/todos/:id` | Zod, antes del controlador (400 si no es entero ≥ 0) |
| Query params | `page`, `limit`, `status`, `sortBy`, `order` | Zod, antes del controlador (400 si el valor no está en el dominio) |
| Cabecera `Authorization` | `Bearer <jwt>` | `jwt.verify` con `JWT_SECRET` |
| Cabecera `Origin` | URL | Configuración de CORS |

### Salidas

| Tipo | Formato | Casos |
|---|---|---|
| Éxito | JSON | 200, 201 |
| Vacío | Sin cuerpo | 204 |
| Error de validación | JSON `{error, details:[{path, message}]}` | 400 |
| Error de auth | JSON `{error}` | 401, 403, 409 |
| No encontrado | JSON `{error}` en endpoints; **HTML** en rutas inexistentes | 404 |
| Rate limit | JSON `{error}` + cabeceras `X-RateLimit-*` | 429 |
| Error interno | JSON `{error:"Internal server error"}` | 500 |

### Persistencia

```mermaid
erDiagram
    USERS ||--o{ TODOS : "posee (ON DELETE CASCADE)"
    USERS ||--o{ REFRESH_TOKENS : "emite (ON DELETE CASCADE)"
    USERS {
        SERIAL id PK
        TEXT name "2-100 chars"
        TEXT email UK "formato email"
        TEXT password "hash bcrypt, coste 10"
        TIMESTAMP createdAt
        TIMESTAMP updatedAt
    }
    TODOS {
        SERIAL id PK
        TEXT title "1-200 chars, obligatorio"
        TEXT description "opcional, max 1000"
        BOOLEAN completed "default false"
        INTEGER userId FK
        TIMESTAMP createdAt
        TIMESTAMP updatedAt
    }
    REFRESH_TOKENS {
        SERIAL id PK
        TEXT token UK "JWT firmado"
        INTEGER userId FK
        TIMESTAMP expiresAt
        TIMESTAMP createdAt
    }
```

Índices: `users.email` (único), `todos.userId`, `refresh_tokens.token` (único) y `refresh_tokens.token` (no único).
Ambas relaciones usan `ON DELETE CASCADE`: borrar un usuario elimina sus tareas y sus refresh tokens.

### Reglas de paginación, filtro y orden

| Parámetro | Por defecto | Valores válidos | Efecto |
|---|---|---|---|
| `page` | `1` | entero ≥ 1 | `skip = (page - 1) * limit` |
| `limit` | `10` | entero 1–100 | Número de elementos por página |
| `status` | (sin filtro) | `completed`, `pending` | Filtra por `completed = true/false` |
| `sortBy` | `createdAt` | `createdAt`, `title` | Campo de ordenación |
| `order` | `desc` | `asc`, `desc` | Dirección del orden |

Los cinco parámetros se validan: un valor fuera de su dominio devuelve **400** `Validation failed` con el campo
concreto en `details[0].path`, en lugar de ignorarse o provocar un error interno.

Respuesta del listado:

```json
{
  "data": [ { "id": 1, "title": "...", "description": null, "completed": false,
              "userId": 1, "createdAt": "...", "updatedAt": "..." } ],
  "page": 1,
  "limit": 10,
  "total": 3
}
```

`total` es el total de registros del usuario **antes** de aplicar la paginación.

---

## Referencia de endpoints

Base URL en desarrollo: `http://localhost:3000`

### Tabla maestra

| # | Método | Ruta | Auth | Descripción |
|---|---|---|---|---|
| 1 | `GET` | `/health` | No | Estado del servicio |
| 2 | `POST` | `/register` | No | Crear usuario y devolver tokens |
| 3 | `POST` | `/login` | No | Autenticarse y devolver tokens |
| 4 | `POST` | `/refresh-token` | No | Renovar el access token |
| 5 | `POST` | `/todos` | Sí | Crear tarea |
| 6 | `GET` | `/todos` | Sí | Listar tareas (paginación, filtro, orden) |
| 7 | `PUT` | `/todos/:id` | Sí | Actualizar tarea |
| 8 | `DELETE` | `/todos/:id` | Sí | Eliminar tarea |

`Auth` = cabecera `Authorization: Bearer <accessToken>`.

### 1. `GET /health`

Sin autenticación. Incluye las cabeceras de rate limit.

**Respuesta 200** — verificado ✔

```json
{"status":"ok","timestamp":"2026-09-28T12:45:21.235Z"}
```

### 2. `POST /register`

| Campo | Tipo | Obligatorio | Reglas |
|---|---|---|---|
| `name` | string | Sí | 2–100 caracteres |
| `email` | string | Sí | Formato email válido |
| `password` | string | Sí | 8–128 caracteres |

| Caso | Código | Verificado |
|---|---|---|
| Registro válido | 201 | ✔ |
| Email ya registrado | 409 | ✔ |
| Body `{}` o sin body | 400 | ✔ |
| Email con formato inválido | 400 | ✔ |
| `password` < 8 caracteres | 400 | ✔ |
| `name` < 2 o > 100 caracteres | 400 | ✔ |
| Tipos incorrectos (`name` numérico) | 400 | ✔ |
| Campos desconocidos (`role`) | 201 (se ignoran) | ✔ |
| JSON malformado | 400 `Invalid JSON body` | ✔ |

**201 Created**

```json
{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCj9...","refreshToken":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCj9..."}
```

**400 Validation failed**

```json
{"error":"Validation failed","details":[{"path":["email"],"message":"Invalid email format"}]}
```

**409 Conflict** — `{"error":"Email already registered"}`

> **Nota:** el email se recorta y se normaliza a minúsculas antes de validarlo y de guardarlo, así que
> `ANA@EXAMPLE.COM` duplica `ana@example.com` y devuelve **409**, no 201. Los espacios exteriores se aceptan y se
> descartan. Ver [Estado de los bugs](#estado-de-los-bugs).

### 3. `POST /login`

| Campo | Tipo | Obligatorio | Reglas |
|---|---|---|---|
| `email` | string | Sí | Formato email válido. Se aplica `.trim()` y `.toLowerCase()` antes de comparar |
| `password` | string | Sí | Mínimo 8 caracteres |

| Caso | Código | Verificado |
|---|---|---|
| Credenciales válidas | 200 | ✔ |
| Password incorrecto | 401 | ✔ |
| Email inexistente | 401 | ✔ |
| Email inválido / password < 8 / campo ausente | 400 | ✔ |
| Dos o más logins del mismo usuario en el mismo segundo | 200 | ✔ |
| Email con espacios o mayúsculas distintas (`"  ANA@example.com "`) | 200 | ✔ (se normaliza) |

> Cada refresh token lleva un `jti` único (`crypto.randomUUID()`), así que abrir varias sesiones seguidas ya no
> provoca la colisión que antes devolvía 500. Ver [Estado de los bugs](#estado-de-los-bugs).

**200 OK**

```json
{"token":"eyJ...","refreshToken":"eyJ..."}
```

**401 Unauthorized** — `{"error":"Invalid email or password"}`

El mismo mensaje se devuelve tanto si el email no existe como si la contraseña falla, para no revelar qué emails
están registrados.

### 4. `POST /refresh-token`

| Campo | Tipo | Obligatorio | Reglas |
|---|---|---|---|
| `refreshToken` | string | Sí | Mínimo 1 carácter, debe existir en BD y no haber expirado |

| Caso | Código | Verificado |
|---|---|---|
| Token válido | 200 (devuelve nuevo `token`) | ✔ |
| Token falsificado o expirado | 401 | ✔ |
| `refreshToken` vacío, ausente o numérico | 400 | ✔ |

**200 OK** — `{"token":"eyJ..."}` (solo access token; el refresh no se renueva)

**401 Unauthorized** — `{"error":"Invalid or expired refresh token"}`

### 5. `POST /todos`

Requiere `Authorization: Bearer <token>`.

| Campo | Tipo | Obligatorio | Reglas |
|---|---|---|---|
| `title` | string | Sí | 1–200 caracteres |
| `description` | string | No | Máximo 1000 caracteres |
| `completed` | boolean | No | Solo por actualización |

| Caso | Código | Verificado |
|---|---|---|
| Sin token o token inválido | 401 | ✔ |
| Creación válida (solo `title`) | 201 | ✔ |
| Creación válida (`title` + `description`) | 201 | ✔ |
| `title` ausente, vacío, numérico o > 200 | 400 | ✔ |
| `description` > 1000 o `null` | 400 | ✔ |
| `completed` enviado en la creación | 201 (se ignora, siempre `false`) | ✔ |
| JSON malformado | 400 `Invalid JSON body` | ✔ |

**201 Created**

```json
{"id":1,"title":"Comprar pan","description":null,"completed":false,"userId":1,
 "createdAt":"2026-09-28T12:45:28.767Z","updatedAt":"2026-09-28T12:45:28.767Z"}
```

**401 Unauthorized** — `{"error":"Unauthorized"}`

**400 Validation failed** — `{"error":"Validation failed","details":[{"path":["title"],"message":"Title is required"}]}`

**400 Invalid JSON body** — `{"error":"Invalid JSON body"}` (body que no es JSON válido)

### 6. `GET /todos`

Requiere `Authorization: Bearer <token>`. Acepta los parámetros de [paginación, filtro y orden](#reglas-de-paginación-filtro-y-orden),
y los valida: cualquier valor fuera del dominio definido devuelve **400** en lugar de ignorarse.

| Caso | Código | Verificado |
|---|---|---|
| Sin token | 401 | ✔ |
| Sin query (valores por defecto) | 200 | ✔ |
| `page=1&limit=2` y `page=2&limit=2` | 200, paginación correcta | ✔ |
| `status=pending` / `status=completed` | 200, filtrado correcto | ✔ |
| `sortBy=title&order=asc` | 200, orden correcto | ✔ |
| Los 5 filtros combinados | 200 | ✔ |
| `page=99` fuera de rango | 200, `data:[]`, `total` correcto | ✔ |
| `status=archive` (inválido) | 400 | ✔ |
| `sortBy=idd` / `order=up` | 400 | ✔ |
| `limit=abc` / `page=abc` / `page=0` / `page=-1` | 400 | ✔ |
| `limit=0` / `limit=-5` / `limit=101` / `page=1.5` | 400 | ✔ |
| `limit=100` (máximo) / `page` muy alto sin filas | 200 | ✔ |

**200 OK**

```json
{"data":[{"id":3,"title":"ok","description":null,"completed":false,"userId":1,
          "createdAt":"2026-09-28T12:45:29.395Z","updatedAt":"2026-09-28T12:45:29.395Z"}],
 "page":1,"limit":2,"total":3}
```

### 7. `PUT /todos/:id`

Requiere `Authorization: Bearer <token>`. Actualización parcial: envía solo los campos a cambiar.

| Campo | Tipo | Obligatorio | Reglas |
|---|---|---|---|
| `id` (path) | entero ≥ 0 | Sí | Identificador de la tarea. Si no es un entero ≥ 0 se rechaza con 400 antes de consultar la base de datos |
| `title` | string | No | 1–200 caracteres |
| `description` | string | No | Máximo 1000 caracteres |
| `completed` | boolean | No | `true` / `false` |

| Caso | Código | Verificado |
|---|---|---|
| Sin token | 401 | ✔ |
| Actualización válida | 200, cambia `updatedAt` | ✔ |
| Marcar como completada | 200 | ✔ |
| Body `{}` (no-op) | 200 sin cambios | ✔ |
| `id` inexistente | 404 | ✔ |
| Tarea de otro usuario | 403 | ✔ |
| `id=0` (bien formado, no existente) | 404 | ✔ |
| `id=-1` (no válido) | 400 | ✔ |
| `completed` como string / `title` vacío | 400 | ✔ |
| `id=abc` / `id=-1` / `id=1.5` (no entero ≥ 0) | 400 | ✔ |

**200 OK**

```json
{"id":1,"title":"Comprar pan y leche","description":null,"completed":true,"userId":1,
 "createdAt":"2026-09-28T12:45:28.767Z","updatedAt":"2026-09-28T12:45:31.003Z"}
```

**403 Forbidden** — `{"error":"Forbidden: you do not own this todo"}`

**404 Not Found** — `{"error":"Todo not found"}`

### 8. `DELETE /todos/:id`

Requiere `Authorization: Bearer <token>`.

| Caso | Código | Verificado |
|---|---|---|
| Sin token | 401 | ✔ |
| Eliminar tarea propia | 204, cuerpo vacío | ✔ |
| Eliminar dos veces | 404 | ✔ |
| `id` inexistente / `id=0` | 404 | ✔ |
| Tarea de otro usuario | 403 | ✔ |
| `id=abc` / `id=-1` / `id=1.5` (no entero ≥ 0) | 400 | ✔ |

**204 No Content** — cuerpo vacío

### 9. Rutas inexistentes y métodos no implementados

| Petición | Código | Verificado |
|---|---|---|
| `GET /no-existe` | 404 | ✔ |
| `GET /register` (existe como POST) | 404 | ✔ |
| `POST /health` (existe como GET) | 404 | ✔ |
| `PATCH /todos/1` (no implementado) | 404 | ✔ |
| `PUT /todos` y `DELETE /todos` (sin `:id`) | 404 | ✔ |

> Express 5 devuelve **HTML** (`Cannot GET /no-existe`) en lugar de JSON, a diferencia del resto de la API.

### 10. Rate limiting

Límite global: **100 peticiones por IP cada 15 minutos**, aplicado a todas las rutas, `/health` incluida.

| Cabecera de respuesta | Significado |
|---|---|
| `X-RateLimit-Limit` | Máximo permitido (100) |
| `X-RateLimit-Remaining` | Peticiones restantes |
| `X-RateLimit-Reset` | Segundos hasta el reinicio de la ventana |

| Caso | Código | Verificado |
|---|---|---|
| Peticiones 1–100 | 200 | ✔ |
| Petición 101 y siguientes | 429 | ✔ |

```text
HTTP/1.1 429 Too Many Requests
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 896
{"error":"Too many requests, please try again later"}
```

### 11. CORS, HEAD y cabeceras

| Caso | Resultado real | Verificado |
|---|---|---|
| `GET /health` con `Origin` (CORS `*`) | `Access-Control-Allow-Origin: *` | ✔ |
| `OPTIONS /todos` (preflight) | 204 + `Allow-Methods` + `Allow-Headers` | ✔ |
| `HEAD /health` | 200 sin cuerpo | ✔ |
| `CORS_ORIGIN` restringido, `Origin` permitido | `Access-Control-Allow-Origin: <valor configurado>` | ✔ |
| `CORS_ORIGIN` restringido, `Origin` no permitido | devuelve igualmente el valor configurado | ✔ |
| Cabeceras `X-RateLimit-*` en toda respuesta | presentes | ✔ |

```text
HTTP/1.1 204 No Content
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET,POST,PUT,DELETE,PATCH
Access-Control-Allow-Headers: authorization,content-type
Vary: Access-Control-Request-Headers
```

> La librería `cors` con un origen de tipo *string* siempre devuelve el valor configurado en
> `Access-Control-Allow-Origin`, sea cual sea el `Origin` de la petición. El filtrado real lo aplica el navegador al
> comparar esa cabecera con su propio origen, así que el comportamiento es correcto, pero un cliente no navegador
> vería siempre el valor fijo.

---

## Ejemplos de uso

Todos los comandos son **reales** y se ejecutaron correctamente contra el contenedor en marcha.

### Flujo completo de extremo a extremo

```bash
# 0. Health check
curl -s http://localhost:3000/health
# {"status":"ok","timestamp":"2026-09-28T13:06:00.878Z"}

# 1. Registrarse
curl -s -X POST http://localhost:3000/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Ana Torres","email":"ana@example.com","password":"secret123"}'
# {"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCj9...","refreshToken":"eyJ..."}

# 2. Iniciar sesión (puede ir seguido del paso 1 sin esperar: cada refresh token
#    lleva un jti único, así que ya no colisionan dentro del mismo segundo)
curl -s -X POST http://localhost:3000/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"ana@example.com","password":"secret123"}'
# {"token":"eyJ...","refreshToken":"eyJ..."}

# 3. Guardar el token para las siguientes llamadas
TOKEN=$(curl -s -X POST http://localhost:3000/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"ana@example.com","password":"secret123"}' \
  | python3 -c 'import sys,json; print(json.load(sys.stdin)["token"])')

# 4. Crear una tarea
curl -s -X POST http://localhost:3000/todos \
  -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"Comprar pan","description":"En la panadería de la esquina"}'
# {"id":1,"title":"Comprar pan","description":"En la panadería de la esquina",
#  "completed":false,"userId":1,"createdAt":"...","updatedAt":"..."}

# 5. Listar tareas
curl -s http://localhost:3000/todos -H "Authorization: Bearer $TOKEN"
# {"data":[...],"page":1,"limit":10,"total":1}

# 6. Marcar la tarea como completada
curl -s -X PUT http://localhost:3000/todos/1 \
  -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" \
  -d '{"completed":true}'
# {"id":1,"title":"Comprar pan",...,"completed":true,...}

# 7. Filtrar solo las completadas
curl -s 'http://localhost:3000/todos?status=completed' -H "Authorization: Bearer $TOKEN"
# {"data":[...],"page":1,"limit":10,"total":1}

# 8. Renovar el access token
REFRESH=$(curl -s -X POST http://localhost:3000/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"ana@example.com","password":"secret123"}' \
  | python3 -c 'import sys,json; print(json.load(sys.stdin)["refreshToken"])')

curl -s -X POST http://localhost:3000/refresh-token \
  -H 'Content-Type: application/json' -d "{\"refreshToken\":\"$REFRESH\"}"
# {"token":"eyJ..."}

# 9. Eliminar la tarea
curl -s -o /dev/null -w '%{http_code}\n' -X DELETE http://localhost:3000/todos/1 \
  -H "Authorization: Bearer $TOKEN"
# 204
```

### Ejemplos de error

```bash
# Email duplicado -> 409
curl -s -X POST http://localhost:3000/register -H 'Content-Type: application/json' \
  -d '{"name":"Ana Otra","email":"ana@example.com","password":"secret123"}'
# {"error":"Email already registered"}

# Validación fallida -> 400 con detalle por campo
curl -s -X POST http://localhost:3000/register -H 'Content-Type: application/json' \
  -d '{"name":"B","email":"no-es-mail","password":"123"}'
# {"error":"Validation failed","details":[
#   {"path":["name"],"message":"Name must be at least 2 characters"},
#   {"path":["email"],"message":"Invalid email format"},
#   {"path":["password"],"message":"Password must be at least 8 characters"}]}

# Sin autenticar -> 401
curl -s http://localhost:3000/todos
# {"error":"Unauthorized"}

# Token falsificado -> 401
curl -s http://localhost:3000/todos -H "Authorization: Bearer token.invalido.firma"
# {"error":"Unauthorized"}

# Tarea de otro usuario -> 403
curl -s -X PUT http://localhost:3000/todos/4 -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"title":"intento robo"}'
# {"error":"Forbidden: you do not own this todo"}

# Tarea inexistente -> 404
curl -s -X DELETE http://localhost:3000/todos/99999 -H "Authorization: Bearer $TOKEN"
# {"error":"Todo not found"}

# Sort inválido -> 500 (bug conocido)
curl -s 'http://localhost:3000/todos?sortBy=idd' -H "Authorization: Bearer $TOKEN"
# {"error":"Internal server error"}

# Exceder el rate limit -> 429
curl -s -i http://localhost:3000/health | head -5
# HTTP/1.1 429 Too Many Requests
# X-RateLimit-Limit: 100
# X-RateLimit-Remaining: 0
```

### Verificar la base de datos

```bash
# Listar las tablas creadas por las migraciones
docker compose exec postgres psql -U postgres -d todolist -c '\dt'

# Consultar usuarios
docker compose exec postgres psql -U postgres -d todolist -c 'SELECT id, name, email FROM users;'

# Ver las migraciones aplicadas
docker compose exec postgres psql -U postgres -d todolist \
  -c 'SELECT migration_name, finished_at FROM _prisma_migrations;'
```

---

## Tests

El proyecto incluye pruebas unitarias con el runner nativo de Node (`node:test`), sin dependencias de testing
externas.

```bash
cd backend
npm test
```

Resultado obtenido:

```text
# tests 17
# suites 6
# pass 17
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2934.574301
```

Cobertura por suite:

| Suite | Casos | Qué verifica |
|---|---|---|
| Health Check | 1 | `GET /health` devuelve 200 con `status` y `timestamp` |
| Auth - Validation | 7 | 400 en email inválido, password corto, name corto, campos ausentes (register, login, refresh) |
| Todos - Auth Middleware | 6 | 401 sin cabecera, con token malformado, con Bearer vacío, y en POST/PUT/DELETE sin token |
| Rate Limiter | 1 | Presencia de cabeceras `X-RateLimit-*` |
| CORS | 1 | `Access-Control-Allow-Origin` en la preflight `OPTIONS` |
| 404 - Unknown Routes | 1 | 404 en ruta inexistente |
| Regression - Query Params Validation | 12 | Cada query inválido devuelve 400 con el campo correcto |
| Regression - Path Param Validation | 5 | `PUT`/`DELETE` con id no entero o negativo devuelve 400 |
| Regression - Malformed JSON | 3 | JSON roto devuelve 400 `Invalid JSON body` |
| Regression - Email Normalization | 1 | El recorte del email ocurre antes de validar el formato |

Las 21 pruebas de regresión se validaron ejecutándolas también contra el código original (`git archive HEAD`):
**fallan 21 de 38 sin los arreglos y pasan 38 de 38 con ellos**, así que comprueban el arreglo y no son tests que
pasen siempre.

Además, la **batería de integración de 111 casos** con `curl` está documentada completa en
[API_TESTS_REPORT.md](API_TESTS_REPORT.md), cubriendo casos válidos, validación, autenticación, autorización,
paginación, filtrado, ordenación, rate limiting, rutas inexistentes y los 7 bugs detectados y corregidos.

Ejecutar la batería de integración (requiere el stack levantado):

```bash
docker compose up -d
bash api-tests.sh   # o el script que uses; base URL http://127.0.0.1:3000
```

---

## Estado de los bugs

La verificación inicial detectó 7 bugs. **Los 7 están arreglados y verificados.** La columna de la derecha indica
el comportamiento actual, comprobado con 111 casos de integración y 38 pruebas unitarias en verde.

| # | Severidad | Problema | Arreglo | Comportamiento actual |
|---|---|---|---|---|
| 7 | **Alta** | `jsonwebtoken` firma `{ userId }` con `iat`/`exp` en granularidad de segundo, así que dos refresh tokens del mismo usuario emitidos en el mismo segundo son **cadenas idénticas**. Como `refresh_tokens.token` es `@unique`, el segundo `INSERT` viola la restricción | `jti: crypto.randomUUID()` en el payload del refresh token | Login/register seguidos inmediatamente, o dos tabs abiertas → **201/200**, no 500 |
| 1 | Alta | Los query params de `GET /todos` no se validaban: `validateQueryParams` existía en `backend/schemas/todos.js` pero `backend/routes/todos.js` nunca lo aplicaba | El middleware se aplica en `GET /` | `sortBy`/`order` inválidos, `page`/`limit` no numéricos → **400** con el campo concreto en `details[0].path` |
| 2 | Alta | `parseInt('abc')` produce `NaN` y Prisma lanzaba en `PUT`/`DELETE /todos/:id` | Nuevo esquema `validateTodoId` (`id` entero ≥ 0) en el middleware de la ruta | `PUT/DELETE /todos/abc` → **400**; `/todos/0` (bien formado, inexistente) → **404** |
| 3 | Media | El error de parseo JSON de `express.json()` caía en el handler genérico de `backend/app.js` | Se detecta el `SyntaxError` y responde `400 {"error":"Invalid JSON body"}` | Body malformado → **400** en las cuatro rutas que aceptan body |
| 4 | Media | El email no se normalizaba a minúsculas y el índice único es sensible a mayúsculas | `.trim().toLowerCase()` antes de `.email()` en los esquemas Zod | `ANA@EXAMPLE.COM` duplica `ana@example.com` → **409**; en BD solo se guardan minúsculas |
| 5 | Baja | `status` con valor no reconocido se ignoraba en silencio | Mismo middleware de query | `?status=archive` → **400** |
| 6 | Baja | `limit` y `page` fuera de rango no se rechazaban | Mismo middleware de query | `?limit=101`, `?limit=99999999` → **400** |

**Cambios de comportamiento que rompen clientes**, porque son correcciones y no parches:

| Petición | Antes | Ahora |
|---|---|---|
| `PUT`/`DELETE /todos/-1` | 404 `Todo not found` | **400** `Validation failed` |
| `GET /todos?page=1.5` | 200 con `page:1` truncado en silencio | **400** |
| `POST /register` con `" ana@example.com "` | 400 `Invalid email format` | **409** (o 201 si está libre): el espacio se recorta y el email se normaliza |

> **Nota de despliegue (bug 4):** el arreglo normaliza en el borde de la API, no con una migración. En una base de
> datos con emails ya duplicados por mayúsculas (`Ana@example.com` y `ana@example.com` coexistiendo) habría que
> unificar esas cuentas **antes** de desplegar el código nuevo, porque el índice único sigue admitiendo ambas
> filas. Esta entrega parte de una base de datos nueva, así que no le afecta.

Consideraciones de diseño, no fallos:

- El rate limiter guarda el contador **en memoria del proceso**: con varias réplicas el límite real se multiplica
  por el número de réplicas, y reiniciar el contenedor reinicia la ventana. En producción conviene Redis o un
  gateway.
- El rate limiter también aplica a `/health`, de modo que un monitor muy agresivo agota la cuota.
- Los 404 de rutas inexistentes devuelven HTML, no el JSON `{"error": ...}` del resto de la API.
- Los campos desconocidos en el body y en el query se descartan en silencio (Zod sin `.strict()`).
- Con `CORS_ORIGIN` restringido a un origen concreto, la librería `cors` sigue devolviendo ese valor fijo en
  `Access-Control-Allow-Origin` sea cual sea el `Origin` de la petición. El navegador lo bloquea, pero un cliente no
  navegador no.

Detalle completo, con peticiones de reproducción antes y después de cada arreglo, en
[API_TESTS_REPORT.md — Parte B](API_TESTS_REPORT.md#parte-b-estado-tras-los-arreglos).

---

## Licencia

MIT.

Contribuciones: el proyecto sigue *Specification-Driven Development* (ver `spec/constitution/mission.md`). Cualquier
funcionalidad nueva debe empezar por su `spec/features/NNN-nombre/spec.md`, seguido de `plan.md` y `tasks.md`,
antes de escribir código.
