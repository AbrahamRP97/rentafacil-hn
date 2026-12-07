# RentaFácil HN

Plataforma web de alquiler de propiedades en Honduras. Permite a propietarios publicar casas, apartamentos o cuartos, y a inquilinos reservar, firmar contrato y pagar desde la misma plataforma.

Código de verificación: LEARN-CAP-2E9002AF

Producción:
- Frontend: https://rentafacil-hn.vercel.app
- Backend: https://rentafacil-hn-backend.onrender.com

## Verificación del sitio

- Healthcheck de la API: https://rentafacil-hn.vercel.app/api/health (Vercel lo reenvía a la API en Render y responde JSON con `status` y `timestamp`)
- PWA instalable: `manifest.webmanifest`, service worker (`sw.js`) y página sin conexión (`offline.html`)
- Código de verificación `LEARN-CAP-2E9002AF`: en este README, en la meta `verificacion` del sitio y en https://rentafacil-hn.vercel.app/verificacion.txt

## Problema

Los propietarios pequeños manejan sus alquileres por WhatsApp o Facebook y llevan los cobros en cuaderno. No tienen respaldo de los pagos ni un registro claro de quién está al día.

## Funcionalidades

- Registro e inicio de sesión con roles (anfitrión / inquilino)
- Publicación de propiedades con imágenes, ubicación y mapa
- Precios dinámicos por noche, semana y mes a partir de la renta mensual
- Reservas con calendario de disponibilidad
- Contrato digital con firma electrónica
- Pagos en efectivo, transferencia (con comprobante) y tarjeta (Stripe), con recibo
- Chat entre inquilino y propietario
- Calificaciones y perfil de usuario
- Panel del propietario y panel de administración de la plataforma (comisiones)

## Stack

- Frontend: React + Vite (Vercel)
- Backend: Node.js + Express (Render)
- Base de datos: Supabase (PostgreSQL, Auth, Storage)
- Pagos: Stripe

## Estructura

```
backend/    API REST (src/routes, src/utils)
frontend/   Aplicación React (src/pages, src/components, src/context, src/services)
supabase/   Configuración y migraciones de la base de datos
database/   Scripts SQL iniciales
```

## Instalación local

Backend:
```
cd backend
npm install
cp .env.example .env
npm run dev
```

Frontend:
```
cd frontend
npm install
npm run dev
```

Base de datos:
```
npx supabase link --project-ref <project-ref>
npx supabase db push
```

Los archivos .env no se suben al repositorio; usar backend/.env.example como referencia.

## Autor

Abraham Rivera - AbrahamRP97
