# ADR-001: Usar Supabase (PostgreSQL gestionado) en lugar de un servidor de base de datos propio

- **Estado:** Aceptada
- **Fecha:** 2026-12-06 (documentada de forma retroactiva)

## Contexto

RentaFácil HN maneja datos relacionales, como propiedades, reservas, contratos y pagos, que necesitan integridad referencial y operaciones atómicas. También necesita autenticar usuarios y guardar archivos. Es un proyecto académico con un equipo pequeño y sin presupuesto para operar servidores.

## Decisión

- Usar el PostgreSQL gestionado por Supabase como base de datos principal.
- Usar Supabase Storage para los archivos y Supabase Auth para los usuarios (ver ADR-002).
- Solo la API Express lee y escribe datos, con el cliente de Supabase; el esquema se versiona en `supabase/migrations`.

## Alternativas consideradas

- Servidor de base de datos propio: hay que instalarlo, respaldarlo y actualizarlo, y resolver aparte la autenticación y los archivos.
- Base de datos NoSQL gestionada: el dominio es relacional y se perderían la integridad referencial y las transacciones.

## Consecuencias

### Positivas
- No hay servidor de base de datos que operar.
- Las reglas de integridad y las operaciones de varios pasos se aplican en la propia base.
- Datos, autenticación y archivos comparten un mismo proveedor y un mismo cliente.

### Negativas
- Dependencia del proveedor: cambiar de Supabase implica reescribir el acceso a datos y migrar usuarios y archivos.
- La lógica de negocio queda repartida entre funciones de la base y la API Express.
- No se usa RLS, por lo que la autorización depende de la API.
