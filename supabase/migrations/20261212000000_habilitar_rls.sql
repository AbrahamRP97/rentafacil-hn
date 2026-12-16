-- YA APLICADO EN PRODUCCIÓN a mano (SQL Editor, 2026-12-12). Este archivo solo registra el estado real.
-- Sin políticas a propósito: la clave pública no accede a ninguna tabla. Solo accede el backend, con la
-- clave secreta, que omite RLS.
-- Ejecutarlo otra vez no cambia nada: ENABLE ROW LEVEL SECURITY sobre una tabla que ya lo tiene no falla.

ALTER TABLE "public"."calificaciones"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."config_comisiones"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."config_precios"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."contratos"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."favoritos"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."imagenes_propiedad" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."inquilinos"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."mensajes"           ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."pagos"              ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."propiedades"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."propietarios"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."reservas"           ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."ubicaciones"        ENABLE ROW LEVEL SECURITY;
