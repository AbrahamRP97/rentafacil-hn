CREATE TABLE "public"."favoritos" (
  "id_favorito"    integer                  GENERATED ALWAYS AS IDENTITY,
  "id_inquilino"   integer                  NOT NULL,
  "id_propiedad"   integer                  NOT NULL,
  "fecha_creacion" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "favoritos_pkey" PRIMARY KEY (id_favorito),
  CONSTRAINT "uk_favorito_inquilino_propiedad" UNIQUE (id_inquilino, id_propiedad)
);

ALTER TABLE "public"."favoritos"
  ADD CONSTRAINT "fk_favoritos_inquilinos" FOREIGN KEY (id_inquilino) REFERENCES public.inquilinos(id_inquilino) ON DELETE CASCADE;

ALTER TABLE "public"."favoritos"
  ADD CONSTRAINT "fk_favoritos_propiedades" FOREIGN KEY (id_propiedad) REFERENCES public.propiedades(id_propiedad) ON DELETE CASCADE;

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."favoritos_id_favorito_seq" TO "anon", "authenticated";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."favoritos_id_favorito_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."favoritos_id_favorito_seq" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."favoritos" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."favoritos" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."favoritos" TO "service_role";
