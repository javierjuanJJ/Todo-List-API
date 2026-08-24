# Mission

## Vision

Construir una API RESTful de gestión de tareas (Todo List) que sirva como referencia arquitectónica para aplicaciones backend con autenticación JWT, control de acceso por propietario y especificaciones vivas (Specification-Driven Development).

## Objetivos

1. **Seguridad primero**: Cifrado obligatorio de contraseñas (bcrypt), tokens JWT con refresh, aislamiento de recursos por `userId` para prevenir IDOR.
2. **Validación estricta**: Cada endpoint validado con Zod schemas antes de llegar al controller.
3. **Separación de responsabilidades**: Patrón MVC limpio — routes → middlewares → controllers → models → Prisma.
4. **Documentación viva**: Cada feature documentada en `spec/` con spec, plan y tasks antes de implementar.
5. **Cobertura de tests**: Suite de integración con `node:test` cubriendo todos los flujos críticos.

## Principios

- **SDD (Specification-Driven Development)**: Todo código nace de una especificación escrita.
- **Zero trust en inputs**: Nunca confiar en datos del cliente; validar siempre.
- **Fail fast**: Errores tempranos con mensajes descriptivos y status codes correctos.
- **Stateless**: La API no guarda estado en memoria; todo en PostgreSQL vía Prisma.

## No-hacer

- No exponer `JWT_SECRET` ni credenciales en el repositorio.
- No permitir acceso a recursos de otros usuarios (IDOR).
- No retornar contraseñas hasheadas en ninguna respuesta.
- No usar `eval()` o ejecución dinámica de código.
