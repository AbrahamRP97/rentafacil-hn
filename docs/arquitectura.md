# Arquitectura de RentaFácil HN
RentaFácil HN es una plataforma web para alquilar propiedades en Honduras: publicación, reservas, contratos digitales, pagos y chat entre inquilinos y propietarios. Tiene una aplicación web en React y una API REST en Express; los datos, la autenticación y los archivos están en Supabase.

Actores:
- **Inquilino:** busca propiedades, reserva, paga y chatea con el propietario.
- **Anfitrión / propietario:** publica propiedades, aprueba reservas y confirma pagos.
- **Administrador:** revisa comisiones y liquida saldos a los propietarios.

## Nivel 1: Contexto

```mermaid
C4Context
  title RentaFácil HN - Contexto
  Person(inquilino, "Inquilino")
  Person(anfitrion, "Anfitrión / propietario")
  Person(admin, "Administrador")
  System(rf, "RentaFácil HN", "Plataforma web de alquiler")
  System_Ext(supabase, "Supabase", "Datos, autenticación y archivos")
  System_Ext(stripe, "Stripe", "Pagos con tarjeta")
  System_Ext(nominatim, "Nominatim", "Geocodificación de OpenStreetMap")
  Rel(inquilino, rf, "Reserva, paga y chatea")
  Rel(anfitrion, rf, "Publica y gestiona propiedades")
  Rel(admin, rf, "Gestiona comisiones")
  Rel(inquilino, stripe, "Paga con tarjeta")
  Rel(rf, supabase, "Guarda datos, autentica y almacena archivos")
  Rel(rf, stripe, "Crea y verifica pagos")
  Rel(rf, nominatim, "Obtiene coordenadas de una dirección")
```

## Nivel 2: Contenedores

```mermaid
C4Container
  title RentaFácil HN - Contenedores
  Person(usuario, "Usuario", "Inquilino, anfitrión o administrador")
  System_Boundary(rf, "RentaFácil HN") {
    Container(spa, "Aplicación web", "React, Vite", "Desplegada en Vercel")
    Container(api, "API REST", "Node.js, Express", "Desplegada en Render")
  }
  System_Boundary(sb, "Supabase") {
    Container(auth, "Auth", "Supabase Auth", "Usuarios y sesiones")
    ContainerDb(db, "PostgreSQL", "Base de datos", "Datos del dominio")
    Container(storage, "Storage", "Supabase Storage", "Imágenes y comprobantes")
  }
  System_Ext(stripe, "Stripe", "Stripe Checkout")
  System_Ext(nominatim, "Nominatim", "Geocodificación")
  Rel(usuario, spa, "Usa", "HTTPS")
  Rel(usuario, stripe, "Paga con tarjeta tras ser redirigido", "HTTPS")
  Rel(spa, auth, "Inicia sesión y obtiene el token", "supabase-js")
  Rel(spa, api, "Llama a la API con el token", "JSON, HTTPS")
  Rel(spa, storage, "Muestra imágenes por URL pública", "HTTPS")
  Rel(api, auth, "Valida el token")
  Rel(api, db, "Lee y escribe datos")
  Rel(api, storage, "Sube y borra archivos")
  Rel(api, stripe, "Crea y verifica sesiones de pago")
  Rel(api, nominatim, "Obtiene coordenadas")
```

Las decisiones de persistencia y autenticación están documentadas en
[ADR-001](adr/ADR-001-persistencia.md) y [ADR-002](adr/ADR-002-auth.md).
