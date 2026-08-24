# Tech Stack

## Lenguaje y Runtime

- **Lenguaje**: JavaScript (ES2022+)
- **Runtime**: Node.js (>=18.x)
- **Módulos**: ES Modules (`"type": "module"` en `package.json`)

## Framework y Servidor

- **Framework**: Express 5
- **Servidor**: HTTP nativo de Node.js bajo Express

## Base de Datos

- **Motor**: PostgreSQL (>=14)
- **ORM**: Prisma (latest)
- **Cliente**: `@prisma/client`
- **Schema**: `backend/prisma/schema.prisma`

### Modelos de Prisma

```
User {
  id        Int       @id @default(autoincrement())
  name      String
  email     String    @unique
  password  String
  todos     Todo[]
  refreshTokens RefreshToken[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

Todo {
  id          Int       @id @default(autoincrement())
  title       String
  description String?
  completed   Boolean   @default(false)
  userId      Int
  user        User      @relation(fields: [userId], references: [id])
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
}

RefreshToken {
  id        Int      @id @default(autoincrement())
  token     String   @unique
  userId    Int
  user      User     @relation(fields: [userId], references: [id])
  expiresAt DateTime
  createdAt DateTime @default(now())
}
```

## Validación

- **Librería**: Zod
- **Ubicación**: `backend/schemas/auth.js`, `backend/schemas/todos.js`

## Autenticación

- **Algoritmo**: JWT (HS256)
- **Contraseñas**: bcrypt (cost factor 10)
- **Headers**: `Authorization: Bearer <token>`

## Tests

- **Framework**: Módulo nativo `node:test`
- **Assertions**: `node:assert`
- **Archivo**: `backend/app.test.js`

## Mapa de Archivos

```
backend/
├── app.js                    # Servidor Express, middlewares, routers
├── config.js                 # Variables de entorno, constantes
├── package.json              # Dependencias, scripts, type: module
├── prisma/
│   └── schema.prisma         # Schema de Prisma (User, Todo, RefreshToken)
├── schemas/
│   ├── auth.js               # validateRegister, validateLogin
│   └── todos.js              # validateTodo, validatePartialTodo
├── models/
│   ├── user.js               # Capa de datos de usuario (Prisma)
│   └── todo.js               # Capa de datos de tareas (Prisma)
├── controllers/
│   ├── auth.js               # Lógica de registro, login, refresh
│   └── todos.js              # Lógica CRUD de tareas
├── routes/
│   ├── auth.js               # POST /register, /login, /refresh-token
│   └── todos.js              # CRUD /todos con middlewares
├── middlewares/
│   ├── auth.js               # Verificación JWT
│   ├── cors.js               # CORS reutilizable
│   └── rateLimiter.js        # Rate limiting / throttling
└── app.test.js               # Suite de tests de integración
```

## Límites Duros (Hard Limits)

1. **Cifrado de passwords**: Obligatorio con bcrypt antes de persistir.
2. **Secrets**: Nunca en repositorio; usar variables de entorno.
3. **IDOR prevention**: Aislar recursos por `userId` en cada query de Prisma.
4. **Status codes**: 201 en creación, 204 en borrado, 400 en validación, 401 en auth, 403 en prohibido, 404 en no encontrado.
