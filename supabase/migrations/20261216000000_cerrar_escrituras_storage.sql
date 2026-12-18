-- YA APLICADO EN PRODUCCIÓN a mano (SQL Editor, 2026-12-16). Este archivo solo registra el estado real.
-- El backend sube y borra archivos con la clave secreta, que omite estas políticas: nadie necesita
-- escribir en Storage con la clave pública. Se conserva "fotos_perfil_select".
-- IF EXISTS: en producción, donde ya no existen, no falla; en una base nueva quita las que crea
-- 20261204032322_remote_schema.sql.

DROP POLICY IF EXISTS "Permitir subir comprobantes de pago" ON "storage"."objects";
DROP POLICY IF EXISTS "Permitir subir imagenes 1j1haju_0"   ON "storage"."objects";
DROP POLICY IF EXISTS "fotos_perfil_insert"                 ON "storage"."objects";
DROP POLICY IF EXISTS "fotos_perfil_delete"                 ON "storage"."objects";
