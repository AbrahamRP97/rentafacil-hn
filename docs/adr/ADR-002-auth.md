# ADR-002: Autenticar con Supabase Auth y validar el token en la API Express

- **Estado:** Aceptada
- **Fecha:** 2026-12-06 (documentada de forma retroactiva)

## Contexto

El sistema tiene tres tipos de usuario: inquilino, anfitrión y administrador. La API necesita saber quién hace cada petición sensible, como editar el perfil o administrar comisiones. Supabase ya se usa para la persistencia (ADR-001) e incluye un servicio de autenticación.

## Decisión

- La aplicación web registra a los usuarios e inicia sesión con Supabase Auth (correo y contraseña).
- Las llamadas protegidas a la API envían el token de la sesión en el header `Authorization: Bearer`.
- En la API, `usuarioDelToken` valida el token con `auth.getUser` y `soloAdmin` exige que el usuario sea administrador según su `app_metadata`.

## Alternativas consideradas

- Autenticación propia en Express: obliga a implementar y custodiar contraseñas cifradas y claves de firma de JWT.
- Verificar la firma del JWT localmente en Express: evita la llamada de red, pero no detecta sesiones cerradas antes de que el token expire.

## Consecuencias

### Positivas
- El proyecto no guarda ni cifra contraseñas; Supabase gestiona el registro y la sesión.
- La identificación del usuario está centralizada en `utils/auth.js`.
- El indicador de administrador está en `app_metadata`, que el usuario no puede modificar desde la aplicación.

### Negativas
- La validación del token se aplica hoy a las rutas más sensibles; falta extenderla al resto de rutas de escritura (trabajo pendiente).
- Cada petición protegida hace una llamada de red a Supabase Auth.
- El rol que usa la interfaz lo elige el usuario al registrarse y solo sirve para mostrar opciones.
