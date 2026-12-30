-- AgroHub - esquema de base de datos PostgreSQL
BEGIN;

CREATE TABLE IF NOT EXISTS usuario (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL,
  cuit varchar(13) NOT NULL UNIQUE,
  fecha_inicio_actividad date,
  rol text NOT NULL CHECK (rol IN ('ADMIN','JEFE','OFICINISTA','ENCARGADO','OPERARIO')),
  foto_perfil text,
  password text NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  perfil_eliminado boolean NOT NULL DEFAULT false,
  creado_por_id int REFERENCES usuario,
  modificado_por_id int REFERENCES usuario,
  creado_en timestamptz NOT NULL DEFAULT now(),
  modificado_en timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS usuario_unico_admin_idx
  ON usuario (rol) WHERE rol = 'ADMIN';

CREATE TABLE IF NOT EXISTS cliente (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL,
  cuit varchar(13) NOT NULL UNIQUE,
  posicion_fiscal text,
  localidad text,
  direccion text,
  telefono text,
  email text,
  grupo_economico boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS cliente_asociado (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cliente_id int NOT NULL REFERENCES cliente ON DELETE CASCADE,
  nombre text NOT NULL,
  cuit varchar(13) NOT NULL UNIQUE,
  direccion text NOT NULL,
  localidad text NOT NULL,
  telefono text NOT NULL
);

CREATE INDEX IF NOT EXISTS cliente_asociado_cliente_id_idx
  ON cliente_asociado (cliente_id);

CREATE TABLE IF NOT EXISTS campania (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  anio_inicio int NOT NULL UNIQUE CHECK (anio_inicio BETWEEN 2000 AND 9998),
  nombre text NOT NULL UNIQUE,
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  CHECK (EXTRACT(MONTH FROM fecha_inicio) = 5 AND EXTRACT(DAY FROM fecha_inicio) = 1),
  CHECK (EXTRACT(MONTH FROM fecha_fin) = 4 AND EXTRACT(DAY FROM fecha_fin) = 30)
);

CREATE TABLE IF NOT EXISTS proveedor (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL,
  cuit varchar(13) NOT NULL UNIQUE,
  localidad text,
  direccion text,
  telefono text,
  email text,
  deudas numeric(14,2) NOT NULL DEFAULT 0,
  registro_pagos jsonb NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS equipo (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL,
  patente text UNIQUE,
  consumo numeric(10,2)
);

CREATE TABLE IF NOT EXISTS tipo_aplicacion (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS cultivo (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS estado_orden (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS estado_compra (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS sesion (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id int NOT NULL REFERENCES usuario ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  fecha_inicio timestamptz NOT NULL DEFAULT now(),
  fecha_fin timestamptz
);

CREATE TABLE IF NOT EXISTS auditoria (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id int REFERENCES usuario ON DELETE SET NULL,
  afectado_id int REFERENCES usuario ON DELETE SET NULL,
  accion text NOT NULL,
  resultado text NOT NULL,
  detalle jsonb NOT NULL DEFAULT '{}',
  fecha timestamptz NOT NULL DEFAULT now()
);

UPDATE auditoria
SET detalle = jsonb_set(
  detalle,
  '{cambios}',
  (detalle->'cambios') - 'password'
)
WHERE jsonb_typeof(detalle->'cambios') = 'object'
  AND (detalle->'cambios') ? 'password';

CREATE TABLE IF NOT EXISTS producto (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL UNIQUE,
  unidad_medida text
);

CREATE TABLE IF NOT EXISTS estado_cultivo (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cultivo_id int NOT NULL REFERENCES cultivo,
  nombre text NOT NULL,
  UNIQUE (cultivo_id, nombre)
);

CREATE TABLE IF NOT EXISTS orden (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  creada_por_id int NOT NULL REFERENCES usuario,
  aceptada_por_id int REFERENCES usuario,
  cliente_id int NOT NULL REFERENCES cliente,
  cliente_nombre text,
  tipo_aplicacion_id int REFERENCES tipo_aplicacion,
  cultivo_id int NOT NULL REFERENCES cultivo,
  estado_orden_id int NOT NULL REFERENCES estado_orden,
  equipo_id int NOT NULL REFERENCES equipo,
  hectareas numeric(10,2) NOT NULL CHECK (hectareas > 0),
  fecha_aplicacion date NOT NULL,
  ubicacion text,
  tipo_cultivo text,
  categoria_aplicacion text,
  productos text,
  riesgo_aledano text,
  tipo_trabajo text,
  variedad_semilla text,
  fertilizacion_semilla text CHECK (fertilizacion_semilla IN ('SIN_FERTILIZACION', 'SIMPLE', 'DOBLE')),
  kg_fertilizante_ha numeric(10,2) CHECK (kg_fertilizante_ha > 0)
);

ALTER TABLE orden ALTER COLUMN tipo_aplicacion_id DROP NOT NULL;
ALTER TABLE orden ADD COLUMN IF NOT EXISTS variedad_semilla text;
ALTER TABLE orden ADD COLUMN IF NOT EXISTS fertilizacion_semilla text;
ALTER TABLE orden ADD COLUMN IF NOT EXISTS kg_fertilizante_ha numeric(10,2);

CREATE TABLE IF NOT EXISTS orden_trabajo (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trabajo_id int UNIQUE REFERENCES orden ON DELETE SET NULL,
  creada_por_id int NOT NULL REFERENCES usuario,
  operador_id int NOT NULL REFERENCES usuario,
  revisada_por_id int REFERENCES usuario,
  equipo_id int REFERENCES equipo ON DELETE SET NULL,
  cliente text NOT NULL,
  tipo_aplicacion text NOT NULL,
  tipo_trabajo text,
  cultivo text NOT NULL,
  hectareas numeric(10,2) NOT NULL CHECK (hectareas > 0),
  ubicacion text,
  observaciones text,
  variedad_semilla text,
  fertilizacion_semilla text CHECK (fertilizacion_semilla IN ('SIN_FERTILIZACION', 'SIMPLE', 'DOBLE')),
  kg_fertilizante_ha numeric(10,2) CHECK (kg_fertilizante_ha > 0),
  precio_por_hectarea numeric(12,2) CHECK (precio_por_hectarea >= 0),
  estado text NOT NULL DEFAULT 'REVISION'
    CHECK (estado IN ('REVISION', 'ACEPTADA', 'RECHAZADA')),
  creada_en timestamptz NOT NULL DEFAULT now(),
  actualizada_en timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE orden_trabajo ADD COLUMN IF NOT EXISTS tipo_trabajo text;
ALTER TABLE orden_trabajo ADD COLUMN IF NOT EXISTS variedad_semilla text;
ALTER TABLE orden_trabajo ADD COLUMN IF NOT EXISTS fertilizacion_semilla text;
ALTER TABLE orden_trabajo ADD COLUMN IF NOT EXISTS kg_fertilizante_ha numeric(10,2);

CREATE INDEX IF NOT EXISTS orden_trabajo_estado_creada_idx
  ON orden_trabajo (estado, creada_en);
CREATE INDEX IF NOT EXISTS orden_trabajo_operador_idx
  ON orden_trabajo (operador_id);

CREATE TABLE IF NOT EXISTS detalle_orden (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  orden_id int NOT NULL REFERENCES orden ON DELETE CASCADE,
  producto_id int NOT NULL REFERENCES producto,
  dosis numeric(10,3),
  precio_por_hectarea numeric(12,2),
  subtotal numeric(14,2)
);

CREATE TABLE IF NOT EXISTS cobro (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  orden_id int NOT NULL REFERENCES orden,
  fecha date NOT NULL DEFAULT current_date,
  monto numeric(14,2) NOT NULL CHECK (monto > 0)
);

CREATE TABLE IF NOT EXISTS compra (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  proveedor_id int NOT NULL REFERENCES proveedor,
  usuario_id int NOT NULL REFERENCES usuario,
  estado_compra_id int NOT NULL REFERENCES estado_compra,
  monto_total numeric(14,2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS detalle_compra (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  compra_id int NOT NULL REFERENCES compra ON DELETE CASCADE,
  producto_comprado text NOT NULL,
  cantidad numeric(12,2) NOT NULL CHECK (cantidad > 0),
  precio_unitario numeric(12,2),
  subtotal numeric(14,2)
);

INSERT INTO estado_orden (nombre)
VALUES ('Borrador'), ('Enviada'), ('Devuelta'), ('Aceptada')
ON CONFLICT DO NOTHING;

INSERT INTO estado_compra (nombre)
VALUES ('Pendiente'), ('Aprobada'), ('Pagada'), ('Cancelada')
ON CONFLICT DO NOTHING;

INSERT INTO tipo_aplicacion (nombre)
VALUES ('Herbicida'), ('Graminicida'), ('Insecticida'), ('Fungicida'), ('Fertilizante')
ON CONFLICT DO NOTHING;

INSERT INTO cultivo (nombre)
VALUES ('Barbecho'), ('Soja'), ('Maíz'), ('Maiz'), ('Trigo'), ('Sorgo'), ('Girasol'), ('Otro')
ON CONFLICT DO NOTHING;

COMMIT;
