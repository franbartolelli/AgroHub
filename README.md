# AgroHub

Aplicación de gestión agrícola con flujos separados de trabajos y órdenes de trabajo.

## Trabajos y órdenes

- **Trabajos**: CRUD existente en `/api/trabajos`, almacenado en el modelo `orden`.
- **Órdenes de trabajo**: registro independiente en `/api/ordenes-trabajo`, almacenado en `orden_trabajo`. Se crean por los roles JEFE, OFICINISTA, ENCARGADO y OPERARIO; solo JEFE y OFICINISTA pueden consultar y revisar la cola pendiente.
- JEFE y OFICINISTA pueden consultar `GET /api/ordenes-trabajo/historial`, con filtros opcionales `desde`, `hasta`, `cliente` y `operario`.
- Al marcar un trabajo como realizado, el backend genera una orden de trabajo asociada de forma idempotente y conserva el flujo existente de trabajos.
- La selección de operador se valida en el backend. Las órdenes solo se muestran en la cola de revisión a JEFE y OFICINISTA. El selector de equipo queda sin opciones hasta que se configure el catálogo.
