# Base de datos AgroHub

Esta configuracion usa PostgreSQL y pgAdmin instalados localmente en Windows, sin Docker.

## Requisitos

- PostgreSQL con `psql` agregado al `PATH`.
- pgAdmin opcional para administrar visualmente la base.

## Crear y inicializar

Desde `backend`, ejecutar:

```powershell
npm run db:setup
```

El script usa las variables `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` y `DB_PASSWORD` de `.env`.
Si el usuario configurado no existe, pide la contraseña del usuario administrador de PostgreSQL y crea el usuario.

Puedes volver a aplicar el esquema de forma idempotente con:

```powershell
npm run db:init
```

## Conectar desde pgAdmin

Agregar un servidor nuevo con:

- Host: `localhost`
- Puerto: `5432`
- Base: `AgroHub`
- Usuario: el valor de `DB_USER`
- Password: el valor de `DB_PASSWORD`

El usuario y la base pueden modificarse en `.env`.
