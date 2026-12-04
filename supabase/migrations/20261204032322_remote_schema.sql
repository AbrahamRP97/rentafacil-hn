SET local check_function_bodies = off;

CREATE SEQUENCE "public"."calificaciones_id_calificacion_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

CREATE SEQUENCE "public"."contratos_id_contrato_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

CREATE SEQUENCE "public"."imagenes_propiedad_id_imagen_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

CREATE SEQUENCE "public"."inquilinos_id_inquilino_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

CREATE SEQUENCE "public"."mensajes_id_mensaje_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

CREATE SEQUENCE "public"."pagos_id_pago_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

CREATE SEQUENCE "public"."propiedades_id_propiedad_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

CREATE SEQUENCE "public"."propietarios_id_propietario_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

CREATE SEQUENCE "public"."reservas_id_reserva_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

CREATE SEQUENCE "public"."ubicaciones_id_ubicacion_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

CREATE TABLE "public"."calificaciones" (
  "id_calificacion" integer                  NOT NULL DEFAULT nextval('public.calificaciones_id_calificacion_seq'::regclass),
  "id_contrato"     integer                  NOT NULL,
  "tipo_autor"      character varying(20)    NOT NULL,
  "puntuacion"      smallint                 NOT NULL,
  "comentario"      text,
  "created_at"      timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "calificaciones_pkey" PRIMARY KEY (id_calificacion),
  CONSTRAINT "chk_calificaciones_autor" CHECK (((tipo_autor)::text = ANY ((ARRAY['propietario'::character varying, 'inquilino'::character varying])::text[]))),
  CONSTRAINT "chk_calificaciones_puntuacion" CHECK (((puntuacion >= 1) AND (puntuacion <= 5))),
  CONSTRAINT "uk_contrato_tipo_autor" UNIQUE (id_contrato, tipo_autor)
);

CREATE TABLE "public"."config_comisiones" (
  "id"              integer                  NOT NULL DEFAULT 1,
  "pct_propietario" numeric(5,2)             NOT NULL DEFAULT 5,
  "pct_inquilino"   numeric(5,2)             NOT NULL DEFAULT 5,
  "updated_at"      timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "config_comisiones_id_check" CHECK ((id = 1)),
  CONSTRAINT "config_comisiones_pct_inquilino_check" CHECK (((pct_inquilino >= (0)::numeric) AND (pct_inquilino <= (30)::numeric))),
  CONSTRAINT "config_comisiones_pct_propietario_check" CHECK (((pct_propietario >= (0)::numeric) AND (pct_propietario <= (30)::numeric))),
  CONSTRAINT "config_comisiones_pkey" PRIMARY KEY (id)
);

CREATE TABLE "public"."config_precios" (
  "id"                     integer      NOT NULL DEFAULT 1,
  "recargo_estadia_corta"  numeric(4,2) NOT NULL DEFAULT 1.40,
  "recargo_estadia_media"  numeric(4,2) NOT NULL DEFAULT 1.25,
  "noches_estadia_media"   integer      NOT NULL DEFAULT 7,
  "noches_estadia_mensual" integer      NOT NULL DEFAULT 28,
  CONSTRAINT "config_precios_id_check" CHECK ((id = 1)),
  CONSTRAINT "config_precios_pkey" PRIMARY KEY (id)
);

CREATE TABLE "public"."contratos" (
  "id_contrato"           integer                  NOT NULL DEFAULT nextval('public.contratos_id_contrato_seq'::regclass),
  "id_reserva"            integer                  NOT NULL,
  "fecha_inicio"          date                     NOT NULL,
  "fecha_fin"             date                     NOT NULL,
  "monto_mensual"         numeric(10,2)            NOT NULL,
  "deposito"              numeric(10,2)            NOT NULL,
  "estado"                character varying(20)    NOT NULL DEFAULT 'activo'::character varying,
  "created_at"            timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"            timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "terminos_aceptados"    boolean                  NOT NULL DEFAULT false,
  "fecha_aceptacion"      timestamp with time zone,
  "nombre_firma"          character varying(200),
  "instrucciones_checkin" text,
  "monto_total"           numeric(10,2),
  CONSTRAINT "chk_contrato_fechas" CHECK ((fecha_fin > fecha_inicio)),
  CONSTRAINT "chk_contratos_estado" CHECK (((estado)::text = ANY ((ARRAY['activo'::character varying, 'finalizado'::character varying, 'cancelado'::character varying])::text[]))),
  CONSTRAINT "contratos_pkey" PRIMARY KEY (id_contrato),
  CONSTRAINT "uk_contratos_reserva" UNIQUE (id_reserva)
);

CREATE TABLE "public"."imagenes_propiedad" (
  "id_imagen"    integer                NOT NULL DEFAULT nextval('public.imagenes_propiedad_id_imagen_seq'::regclass),
  "id_propiedad" integer                NOT NULL,
  "url_imagen"   character varying(500) NOT NULL,
  "es_portada"   boolean                NOT NULL DEFAULT false,
  CONSTRAINT "imagenes_propiedad_pkey" PRIMARY KEY (id_imagen)
);

CREATE TABLE "public"."inquilinos" (
  "id_inquilino" integer                  NOT NULL DEFAULT nextval('public.inquilinos_id_inquilino_seq'::regclass),
  "nombre"       character varying(100)   NOT NULL,
  "apellido"     character varying(100)   NOT NULL,
  "email"        character varying(150)   NOT NULL,
  "telefono"     character varying(20),
  "dni"          character varying(20)    NOT NULL,
  "created_at"   timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "auth_user_id" uuid,
  "foto_url"     text,
  "ciudad"       character varying(100),
  "biografia"    text,
  CONSTRAINT "inquilinos_auth_user_id_key" UNIQUE (auth_user_id),
  CONSTRAINT "inquilinos_pkey" PRIMARY KEY (id_inquilino),
  CONSTRAINT "uk_inquilino_dni" UNIQUE (dni),
  CONSTRAINT "uk_inquilino_email" UNIQUE (email)
);

CREATE TABLE "public"."mensajes" (
  "id_mensaje"     integer                  NOT NULL DEFAULT nextval('public.mensajes_id_mensaje_seq'::regclass),
  "id_propiedad"   integer                  NOT NULL,
  "id_propietario" integer                  NOT NULL,
  "id_inquilino"   integer                  NOT NULL,
  "remitente"      character varying(20)    NOT NULL,
  "contenido"      text                     NOT NULL,
  "leido"          boolean                  NOT NULL DEFAULT false,
  "created_at"     timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chk_mensajes_remitente" CHECK (((remitente)::text = ANY ((ARRAY['propietario'::character varying, 'inquilino'::character varying])::text[]))),
  CONSTRAINT "mensajes_pkey" PRIMARY KEY (id_mensaje)
);

CREATE TABLE "public"."pagos" (
  "id_pago"              integer                  NOT NULL DEFAULT nextval('public.pagos_id_pago_seq'::regclass),
  "id_contrato"          integer                  NOT NULL,
  "monto"                numeric(10,2)            NOT NULL,
  "fecha_pago"           date                     NOT NULL,
  "metodo_pago"          character varying(50)    NOT NULL,
  "estado"               character varying(20)    NOT NULL DEFAULT 'completado'::character varying,
  "referencia"           text,
  "created_at"           timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fecha_confirmacion"   timestamp with time zone,
  "nota_resolucion"      text,
  "comision_inquilino"   numeric(10,2)            NOT NULL DEFAULT 0,
  "comision_propietario" numeric(10,2)            NOT NULL DEFAULT 0,
  "liquidado"            boolean                  NOT NULL DEFAULT false,
  "fecha_liquidacion"    timestamp with time zone,
  CONSTRAINT "chk_pagos_estado" CHECK (((estado)::text = ANY ((ARRAY['completado'::character varying, 'pendiente'::character varying, 'fallido'::character varying])::text[]))),
  CONSTRAINT "chk_pagos_metodo"
    CHECK (((metodo_pago)::text = ANY ((ARRAY['efectivo'::character varying, 'transferencia'::character varying, 'tarjeta'::character varying])::text[]))),
  CONSTRAINT "pagos_pkey" PRIMARY KEY (id_pago)
);

CREATE TABLE "public"."propiedades" (
  "id_propiedad"           integer                  NOT NULL DEFAULT nextval('public.propiedades_id_propiedad_seq'::regclass),
  "id_propietario"         integer                  NOT NULL,
  "id_ubicacion"           integer                  NOT NULL,
  "titulo"                 character varying(200)   NOT NULL,
  "descripcion"            text,
  "precio_mensual"         numeric(10,2)            NOT NULL,
  "habitaciones"           integer                  NOT NULL DEFAULT 1,
  "banos"                  integer                  NOT NULL DEFAULT 1,
  "metros_cuadrados"       numeric(8,2),
  "tipo"                   character varying(50)    NOT NULL,
  "estado"                 character varying(20)    NOT NULL DEFAULT 'disponible'::character varying,
  "created_at"             timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acepta_estadias_cortas" boolean                  NOT NULL DEFAULT true,
  "estancia_minima_noches" integer                  NOT NULL DEFAULT 1,
  "archivada"              boolean                  NOT NULL DEFAULT false,
  CONSTRAINT "chk_propiedades_estado"
    CHECK (((estado)::text = ANY ((ARRAY['disponible'::character varying, 'reservado'::character varying, 'alquilado'::character varying])::text[]))),
  CONSTRAINT "propiedades_estancia_minima_noches_check" CHECK ((estancia_minima_noches >= 1)),
  CONSTRAINT "propiedades_pkey" PRIMARY KEY (id_propiedad)
);

CREATE TABLE "public"."propietarios" (
  "id_propietario" integer                  NOT NULL DEFAULT nextval('public.propietarios_id_propietario_seq'::regclass),
  "nombre"         character varying(100)   NOT NULL,
  "apellido"       character varying(100)   NOT NULL,
  "email"          character varying(150)   NOT NULL,
  "telefono"       character varying(20),
  "dni"            character varying(20)    NOT NULL,
  "created_at"     timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "auth_user_id"   uuid,
  "foto_url"       text,
  "ciudad"         character varying(100),
  "biografia"      text,
  CONSTRAINT "propietarios_auth_user_id_key" UNIQUE (auth_user_id),
  CONSTRAINT "propietarios_pkey" PRIMARY KEY (id_propietario),
  CONSTRAINT "uk_propietario_dni" UNIQUE (dni),
  CONSTRAINT "uk_propietario_email" UNIQUE (email)
);

CREATE TABLE "public"."reservas" (
  "id_reserva"   integer                  NOT NULL DEFAULT nextval('public.reservas_id_reserva_seq'::regclass),
  "id_propiedad" integer                  NOT NULL,
  "id_inquilino" integer                  NOT NULL,
  "fecha_inicio" date                     NOT NULL,
  "fecha_fin"    date                     NOT NULL,
  "estado"       character varying(20)    NOT NULL DEFAULT 'pendiente'::character varying,
  "created_at"   timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chk_reserva_fechas" CHECK ((fecha_fin > fecha_inicio)),
  CONSTRAINT "chk_reservas_estado"
    CHECK (((estado)::text = ANY ((ARRAY['pendiente'::character varying, 'aprobada'::character varying, 'rechazada'::character varying, 'cancelada'::character varying])::text[]))),
  CONSTRAINT "reservas_pkey" PRIMARY KEY (id_reserva)
);

CREATE TABLE "public"."ubicaciones" (
  "id_ubicacion"  integer                NOT NULL DEFAULT nextval('public.ubicaciones_id_ubicacion_seq'::regclass),
  "departamento"  character varying(100) NOT NULL,
  "municipio"     character varying(100) NOT NULL,
  "direccion"     character varying(255) NOT NULL,
  "codigo_postal" character varying(10),
  "latitud"       numeric(10,8),
  "longitud"      numeric(11,8),
  CONSTRAINT "ubicaciones_pkey" PRIMARY KEY (id_ubicacion)
);

ALTER SEQUENCE "public"."calificaciones_id_calificacion_seq" OWNED BY "public"."calificaciones"."id_calificacion";

ALTER SEQUENCE "public"."contratos_id_contrato_seq" OWNED BY "public"."contratos"."id_contrato";

ALTER SEQUENCE "public"."imagenes_propiedad_id_imagen_seq" OWNED BY "public"."imagenes_propiedad"."id_imagen";

ALTER SEQUENCE "public"."inquilinos_id_inquilino_seq" OWNED BY "public"."inquilinos"."id_inquilino";

ALTER SEQUENCE "public"."mensajes_id_mensaje_seq" OWNED BY "public"."mensajes"."id_mensaje";

ALTER SEQUENCE "public"."pagos_id_pago_seq" OWNED BY "public"."pagos"."id_pago";

ALTER SEQUENCE "public"."propiedades_id_propiedad_seq" OWNED BY "public"."propiedades"."id_propiedad";

ALTER SEQUENCE "public"."propietarios_id_propietario_seq" OWNED BY "public"."propietarios"."id_propietario";

ALTER SEQUENCE "public"."reservas_id_reserva_seq" OWNED BY "public"."reservas"."id_reserva";

ALTER SEQUENCE "public"."ubicaciones_id_ubicacion_seq" OWNED BY "public"."ubicaciones"."id_ubicacion";

CREATE OR REPLACE FUNCTION public.fn_aprobar_reserva (
  p_id_reserva            integer,
  p_deposito              numeric DEFAULT NULL::numeric,
  p_instrucciones_checkin text    DEFAULT NULL::text
)
  RETURNS TABLE (
    out_id_contrato   integer,
    out_id_reserva    integer,
    out_fecha_inicio  date,
    out_fecha_fin     date,
    out_monto_mensual numeric,
    out_monto_total   numeric,
    out_deposito      numeric,
    out_estado        character varying
  )
  LANGUAGE plpgsql
  AS $function$
DECLARE
  v_id_propiedad INT;
  v_fecha_inicio DATE;
  v_fecha_fin DATE;
  v_precio_mensual NUMERIC;
  v_estado_reserva VARCHAR;
  v_total NUMERIC;
BEGIN
  SELECT r.id_propiedad, r.fecha_inicio, r.fecha_fin, r.estado
    INTO v_id_propiedad, v_fecha_inicio, v_fecha_fin, v_estado_reserva
  FROM reservas r
  WHERE r.id_reserva = p_id_reserva;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reserva % no encontrada', p_id_reserva;
  END IF;

  IF v_estado_reserva <> 'pendiente' THEN
    RAISE EXCEPTION 'La reserva % ya no está pendiente (estado actual: %)', p_id_reserva, v_estado_reserva;
  END IF;

  SELECT p.precio_mensual INTO v_precio_mensual
  FROM propiedades p
  WHERE p.id_propiedad = v_id_propiedad;

  -- Total de la estadía según las reglas de precios dinámicos
  SELECT q.out_subtotal INTO v_total
  FROM fn_calcular_precio(v_id_propiedad, v_fecha_inicio, v_fecha_fin) q;

  UPDATE reservas r SET estado = 'aprobada' WHERE r.id_reserva = p_id_reserva;
  UPDATE propiedades p SET estado = 'reservado' WHERE p.id_propiedad = v_id_propiedad;

  RETURN QUERY
  INSERT INTO contratos AS c
    (id_reserva, fecha_inicio, fecha_fin, monto_mensual, monto_total, deposito, estado, instrucciones_checkin)
  VALUES
    (p_id_reserva, v_fecha_inicio, v_fecha_fin, v_precio_mensual, v_total, COALESCE(p_deposito, 0), 'activo', p_instrucciones_checkin)
  RETURNING c.id_contrato, c.id_reserva, c.fecha_inicio, c.fecha_fin, c.monto_mensual, c.monto_total, c.deposito, c.estado;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_calcular_comision (
  p_monto numeric
)
  RETURNS TABLE (
    out_comision_inquilino   numeric,
    out_comision_propietario numeric
  )
  LANGUAGE sql
  STABLE
  AS $function$
  SELECT ROUND(p_monto * c.pct_inquilino / 100, 2),
         ROUND(p_monto * c.pct_propietario / 100, 2)
  FROM config_comisiones c
  WHERE c.id = 1;
$function$;

CREATE OR REPLACE FUNCTION public.fn_calcular_precio (
  p_id_propiedad integer,
  p_fecha_inicio date,
  p_fecha_fin    date
)
  RETURNS TABLE (
    out_noches            integer,
    out_tipo_estadia      character varying,
    out_precio_base_noche numeric,
    out_subtotal          numeric,
    out_promedio_noche    numeric
  )
  LANGUAGE plpgsql
  AS $function$
DECLARE
  v_precio_mensual NUMERIC;
  v_acepta_cortas BOOLEAN;
  v_estancia_min INT;
  v_noches INT;
  v_noches_mensual INT;
BEGIN
  IF p_fecha_fin IS NULL OR p_fecha_inicio IS NULL OR p_fecha_fin <= p_fecha_inicio THEN
    RAISE EXCEPTION 'La fecha de fin debe ser posterior a la fecha de inicio';
  END IF;

  SELECT p.precio_mensual, p.acepta_estadias_cortas, p.estancia_minima_noches
    INTO v_precio_mensual, v_acepta_cortas, v_estancia_min
  FROM propiedades p
  WHERE p.id_propiedad = p_id_propiedad;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Propiedad % no encontrada', p_id_propiedad;
  END IF;

  SELECT c.noches_estadia_mensual INTO v_noches_mensual FROM config_precios c WHERE c.id = 1;

  v_noches := p_fecha_fin - p_fecha_inicio;

  IF v_noches < v_estancia_min THEN
    RAISE EXCEPTION 'Esta propiedad requiere una estancia mínima de % noche(s)', v_estancia_min;
  END IF;

  IF v_noches < v_noches_mensual AND NOT v_acepta_cortas THEN
    RAISE EXCEPTION 'Esta propiedad solo acepta estadías de % noches o más', v_noches_mensual;
  END IF;

  RETURN QUERY
  SELECT v_noches, e.out_tipo_estadia, e.out_precio_base_noche, e.out_subtotal, e.out_promedio_noche
  FROM fn_precio_estadia(v_precio_mensual, v_noches) e;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_cancelar_contrato (
  p_id_contrato integer
)
  RETURNS TABLE (
    out_id_contrato integer,
    out_estado      character varying
  )
  LANGUAGE plpgsql
  AS $function$
DECLARE
  v_id_reserva INT;
  v_id_propiedad INT;
  v_estado_contrato VARCHAR;
BEGIN
  SELECT c.id_reserva, c.estado INTO v_id_reserva, v_estado_contrato
  FROM contratos c
  WHERE c.id_contrato = p_id_contrato;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contrato % no encontrado', p_id_contrato;
  END IF;

  IF v_estado_contrato = 'cancelado' THEN
    RAISE EXCEPTION 'El contrato % ya está cancelado', p_id_contrato;
  END IF;

  SELECT r.id_propiedad INTO v_id_propiedad
  FROM reservas r
  WHERE r.id_reserva = v_id_reserva;

  UPDATE contratos c SET estado = 'cancelado' WHERE c.id_contrato = p_id_contrato;
  UPDATE reservas r SET estado = 'cancelada' WHERE r.id_reserva = v_id_reserva;
  UPDATE propiedades p SET estado = 'disponible' WHERE p.id_propiedad = v_id_propiedad;

  RETURN QUERY
  SELECT c.id_contrato, c.estado FROM contratos c WHERE c.id_contrato = p_id_contrato;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_precio_estadia (
  p_precio_mensual numeric,
  p_noches         integer
)
  RETURNS TABLE (
    out_tipo_estadia      character varying,
    out_precio_base_noche numeric,
    out_subtotal          numeric,
    out_promedio_noche    numeric
  )
  LANGUAGE plpgsql
  AS $function$
DECLARE
  v_cfg config_precios%ROWTYPE;
  v_base NUMERIC;
  v_tope NUMERIC;
  v_tipo VARCHAR;
  v_subtotal NUMERIC;
BEGIN
  IF p_precio_mensual IS NULL OR p_precio_mensual <= 0 THEN
    RAISE EXCEPTION 'El precio mensual debe ser mayor que cero';
  END IF;

  IF p_noches IS NULL OR p_noches < 1 THEN
    RAISE EXCEPTION 'La estadía debe ser de al menos 1 noche';
  END IF;

  SELECT * INTO v_cfg FROM config_precios WHERE id = 1;

  v_base := p_precio_mensual / 30;
  v_tope := v_base * v_cfg.noches_estadia_mensual;

  IF p_noches >= v_cfg.noches_estadia_mensual THEN
    v_tipo := 'mensual';
    v_subtotal := v_base * p_noches;
  ELSIF p_noches >= v_cfg.noches_estadia_media THEN
    v_tipo := 'semanal';
    v_subtotal := LEAST(v_base * p_noches * v_cfg.recargo_estadia_media, v_tope);
  ELSE
    v_tipo := 'corta';
    v_subtotal := LEAST(v_base * p_noches * v_cfg.recargo_estadia_corta, v_tope);
  END IF;

  RETURN QUERY
  SELECT v_tipo, ROUND(v_base, 2), ROUND(v_subtotal, 2), ROUND(v_subtotal / p_noches, 2);
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_registrar_pago (
  p_id_contrato integer,
  p_monto       numeric,
  p_metodo_pago character varying,
  p_referencia  text              DEFAULT NULL::text,
  p_fecha_pago  date              DEFAULT CURRENT_DATE
)
  RETURNS TABLE (
    out_id_pago     integer,
    out_id_contrato integer,
    out_monto       numeric,
    out_fecha_pago  date,
    out_metodo_pago character varying,
    out_estado      character varying,
    out_referencia  text
  )
  LANGUAGE plpgsql
  AS $function$
DECLARE
  v_estado VARCHAR;
  v_com_inq NUMERIC;
  v_com_prop NUMERIC;
  v_limite_efectivo CONSTANT NUMERIC := 10000;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM contratos c WHERE c.id_contrato = p_id_contrato) THEN
    RAISE EXCEPTION 'Contrato % no encontrado', p_id_contrato;
  END IF;

  IF p_monto IS NULL OR p_monto <= 0 THEN
    RAISE EXCEPTION 'El monto debe ser mayor a cero';
  END IF;

  SELECT cc.out_comision_inquilino, cc.out_comision_propietario
    INTO v_com_inq, v_com_prop
  FROM fn_calcular_comision(p_monto) cc;

  v_com_inq  := COALESCE(v_com_inq, 0);
  v_com_prop := COALESCE(v_com_prop, 0);

  IF p_metodo_pago = 'efectivo' THEN
    IF p_monto + v_com_inq > v_limite_efectivo THEN
      RAISE EXCEPTION 'El pago en efectivo no puede superar L. 10,000.00 en total (incluye el cargo de servicio). Para montos mayores usa transferencia o tarjeta';
    END IF;

    IF EXISTS (
      SELECT 1 FROM pagos pg
      WHERE pg.id_contrato = p_id_contrato
        AND pg.metodo_pago = 'efectivo'
        AND pg.estado = 'pendiente'
    ) THEN
      RAISE EXCEPTION 'Ya tienes un pago en efectivo pendiente de confirmación en este contrato';
    END IF;

    v_estado := 'pendiente';
  ELSE
    v_estado := 'completado';
  END IF;

  RETURN QUERY
  INSERT INTO pagos AS pg (id_contrato, monto, fecha_pago, metodo_pago, estado, referencia,
                           comision_inquilino, comision_propietario)
  VALUES (p_id_contrato, p_monto, p_fecha_pago, p_metodo_pago, v_estado, p_referencia,
          v_com_inq, v_com_prop)
  RETURNING pg.id_pago, pg.id_contrato, pg.monto, pg.fecha_pago, pg.metodo_pago, pg.estado, pg.referencia;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_resolver_pago_efectivo (
  p_id_pago      integer,
  p_auth_user_id uuid,
  p_aceptar      boolean,
  p_nota         text    DEFAULT NULL::text
)
  RETURNS TABLE (
    out_id_pago     integer,
    out_id_contrato integer,
    out_monto       numeric,
    out_estado      character varying
  )
  LANGUAGE plpgsql
  AS $function$
DECLARE
  v_id_contrato INT;
  v_metodo VARCHAR;
  v_estado_actual VARCHAR;
  v_dueno UUID;
BEGIN
  SELECT pg.id_contrato, pg.metodo_pago, pg.estado
    INTO v_id_contrato, v_metodo, v_estado_actual
  FROM pagos pg
  WHERE pg.id_pago = p_id_pago;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pago % no encontrado', p_id_pago;
  END IF;

  SELECT pr.auth_user_id INTO v_dueno
  FROM contratos c
  JOIN reservas r     ON r.id_reserva = c.id_reserva
  JOIN propiedades p  ON p.id_propiedad = r.id_propiedad
  JOIN propietarios pr ON pr.id_propietario = p.id_propietario
  WHERE c.id_contrato = v_id_contrato;

  IF v_dueno IS NULL OR v_dueno <> p_auth_user_id THEN
    RAISE EXCEPTION 'Solo el propietario de la propiedad puede confirmar este pago';
  END IF;

  IF v_metodo <> 'efectivo' THEN
    RAISE EXCEPTION 'Solo los pagos en efectivo requieren confirmación';
  END IF;

  IF v_estado_actual <> 'pendiente' THEN
    RAISE EXCEPTION 'Este pago ya fue resuelto';
  END IF;

  RETURN QUERY
  UPDATE pagos AS pg
  SET estado = CASE WHEN p_aceptar THEN 'completado' ELSE 'fallido' END,
      fecha_confirmacion = NOW(),
      nota_resolucion = p_nota
  WHERE pg.id_pago = p_id_pago
  RETURNING pg.id_pago, pg.id_contrato, pg.monto, pg.estado;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_simular_precios (
  p_precio_mensual numeric
)
  RETURNS TABLE (
    out_noches         integer,
    out_tipo_estadia   character varying,
    out_subtotal       numeric,
    out_promedio_noche numeric
  )
  LANGUAGE plpgsql
  AS $function$
BEGIN
  RETURN QUERY
  SELECT n, e.out_tipo_estadia, e.out_subtotal, e.out_promedio_noche
  FROM unnest(ARRAY[1, 2, 3, 7, 14, 30]) AS n,
       LATERAL fn_precio_estadia(p_precio_mensual, n) e
  ORDER BY n;
END;
$function$;

ALTER TABLE "public"."calificaciones"
  ADD CONSTRAINT "fk_calificaciones_contratos" FOREIGN KEY (id_contrato) REFERENCES public.contratos(id_contrato) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE "public"."mensajes"
  ADD CONSTRAINT "fk_mensajes_inquilinos" FOREIGN KEY (id_inquilino) REFERENCES public.inquilinos(id_inquilino) ON DELETE CASCADE;

ALTER TABLE "public"."pagos"
  ADD CONSTRAINT "fk_pagos_contratos" FOREIGN KEY (id_contrato) REFERENCES public.contratos(id_contrato) ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE "public"."imagenes_propiedad"
  ADD CONSTRAINT "fk_imagenes_propiedad_propiedades" FOREIGN KEY (id_propiedad) REFERENCES public.propiedades(id_propiedad) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE "public"."mensajes"
  ADD CONSTRAINT "fk_mensajes_propiedades" FOREIGN KEY (id_propiedad) REFERENCES public.propiedades(id_propiedad) ON DELETE CASCADE;

ALTER TABLE "public"."mensajes"
  ADD CONSTRAINT "fk_mensajes_propietarios" FOREIGN KEY (id_propietario) REFERENCES public.propietarios(id_propietario) ON DELETE CASCADE;

ALTER TABLE "public"."propiedades"
  ADD CONSTRAINT "fk_propiedades_propietarios" FOREIGN KEY (id_propietario) REFERENCES public.propietarios(id_propietario) ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE "public"."reservas"
  ADD CONSTRAINT "fk_reservas_inquilinos" FOREIGN KEY (id_inquilino) REFERENCES public.inquilinos(id_inquilino) ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE "public"."reservas"
  ADD CONSTRAINT "fk_reservas_propiedades" FOREIGN KEY (id_propiedad) REFERENCES public.propiedades(id_propiedad) ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE "public"."contratos"
  ADD CONSTRAINT "fk_contratos_reservas" FOREIGN KEY (id_reserva) REFERENCES public.reservas(id_reserva) ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE "public"."propiedades"
  ADD CONSTRAINT "fk_propiedades_ubicaciones" FOREIGN KEY (id_ubicacion) REFERENCES public.ubicaciones(id_ubicacion) ON UPDATE CASCADE ON DELETE RESTRICT;

CREATE POLICY "Permitir subir comprobantes de pago" ON "storage"."objects"
  FOR INSERT
  TO "anon", "authenticated"
  WITH CHECK ((bucket_id = 'comprobantes-pago'::text));

CREATE POLICY "Permitir subir imagenes 1j1haju_0" ON "storage"."objects"
  FOR INSERT
  TO "anon", "authenticated", "service_role"
  WITH CHECK ((bucket_id = 'imagenes-propiedades'::text));

CREATE POLICY "fotos_perfil_delete" ON "storage"."objects"
  FOR DELETE
  TO PUBLIC
  USING ((bucket_id = 'fotos-perfil'::text));

CREATE POLICY "fotos_perfil_insert" ON "storage"."objects"
  FOR INSERT
  TO PUBLIC
  WITH CHECK ((bucket_id = 'fotos-perfil'::text));

CREATE POLICY "fotos_perfil_select" ON "storage"."objects"
  FOR SELECT
  TO PUBLIC
  USING ((bucket_id = 'fotos-perfil'::text));

GRANT EXECUTE ON FUNCTION "public"."fn_aprobar_reserva"(integer, numeric, text) TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."fn_aprobar_reserva"(integer, numeric, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_aprobar_reserva"(integer, numeric, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_aprobar_reserva"(integer, numeric, text) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."fn_calcular_comision"(numeric) TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."fn_calcular_comision"(numeric) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_calcular_comision"(numeric) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_calcular_comision"(numeric) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."fn_calcular_precio"(integer, date, date) TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."fn_calcular_precio"(integer, date, date) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_calcular_precio"(integer, date, date) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_calcular_precio"(integer, date, date) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."fn_cancelar_contrato"(integer) TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."fn_cancelar_contrato"(integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_cancelar_contrato"(integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_cancelar_contrato"(integer) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."fn_precio_estadia"(numeric, integer) TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."fn_precio_estadia"(numeric, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_precio_estadia"(numeric, integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_precio_estadia"(numeric, integer) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."fn_registrar_pago"(integer, numeric, character varying, text, date) TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."fn_registrar_pago"(integer, numeric, character varying, text, date) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_registrar_pago"(integer, numeric, character varying, text, date) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_registrar_pago"(integer, numeric, character varying, text, date) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."fn_resolver_pago_efectivo"(integer, uuid, boolean, text) TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."fn_resolver_pago_efectivo"(integer, uuid, boolean, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_resolver_pago_efectivo"(integer, uuid, boolean, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_resolver_pago_efectivo"(integer, uuid, boolean, text) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."fn_simular_precios"(numeric) TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."fn_simular_precios"(numeric) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_simular_precios"(numeric) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."fn_simular_precios"(numeric) TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."calificaciones_id_calificacion_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."calificaciones_id_calificacion_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."calificaciones_id_calificacion_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."calificaciones_id_calificacion_seq" TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."contratos_id_contrato_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."contratos_id_contrato_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."contratos_id_contrato_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."contratos_id_contrato_seq" TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."imagenes_propiedad_id_imagen_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."imagenes_propiedad_id_imagen_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."imagenes_propiedad_id_imagen_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."imagenes_propiedad_id_imagen_seq" TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."inquilinos_id_inquilino_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."inquilinos_id_inquilino_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."inquilinos_id_inquilino_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."inquilinos_id_inquilino_seq" TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."mensajes_id_mensaje_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."mensajes_id_mensaje_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."mensajes_id_mensaje_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."mensajes_id_mensaje_seq" TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."pagos_id_pago_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."pagos_id_pago_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."pagos_id_pago_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."pagos_id_pago_seq" TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."propiedades_id_propiedad_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."propiedades_id_propiedad_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."propiedades_id_propiedad_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."propiedades_id_propiedad_seq" TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."propietarios_id_propietario_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."propietarios_id_propietario_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."propietarios_id_propietario_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."propietarios_id_propietario_seq" TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."reservas_id_reserva_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."reservas_id_reserva_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."reservas_id_reserva_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."reservas_id_reserva_seq" TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."ubicaciones_id_ubicacion_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."ubicaciones_id_ubicacion_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."ubicaciones_id_ubicacion_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."ubicaciones_id_ubicacion_seq" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."calificaciones" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."calificaciones" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."calificaciones" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."calificaciones" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."config_comisiones" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."config_comisiones" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."config_comisiones" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."config_comisiones" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."config_precios" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."config_precios" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."config_precios" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."config_precios" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."contratos" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."contratos" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."contratos" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."contratos" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."imagenes_propiedad" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."imagenes_propiedad" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."imagenes_propiedad" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."imagenes_propiedad" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."inquilinos" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."inquilinos" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."inquilinos" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."inquilinos" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."mensajes" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."mensajes" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."mensajes" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."mensajes" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."pagos" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."pagos" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."pagos" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."pagos" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."propiedades" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."propiedades" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."propiedades" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."propiedades" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."propietarios" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."propietarios" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."propietarios" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."propietarios" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."reservas" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."reservas" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."reservas" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."reservas" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."ubicaciones" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."ubicaciones" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."ubicaciones" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."ubicaciones" TO "service_role";

