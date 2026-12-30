BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS usuario_unico_admin_idx
  ON usuario (rol) WHERE rol = 'ADMIN';

UPDATE auditoria
SET detalle = jsonb_set(
  detalle,
  '{cambios}',
  (detalle->'cambios') - 'password'
)
WHERE jsonb_typeof(detalle->'cambios') = 'object'
  AND (detalle->'cambios') ? 'password';

COMMIT;
