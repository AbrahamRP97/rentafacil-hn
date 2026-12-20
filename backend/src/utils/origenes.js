// Orígenes que CORS acepta. rentafacil-hn.vercel.app se mantiene durante la transición
// a rentuani.vercel.app; los previews siguen el nombre del proyecto en Vercel (rentafacil-hn).
export const ORIGENES_PERMITIDOS = ['https://rentafacil-hn.vercel.app', 'https://rentuani.vercel.app', 'http://localhost:5173']
export const PREVIEW_VERCEL = /^https:\/\/rentafacil-hn-[a-z0-9-]+-ceutec\.vercel\.app$/

// Sin Origin: curl, health checks de Render y llamadas servidor a servidor
export const origenPermitido = (origin) =>
  !origin || ORIGENES_PERMITIDOS.includes(origin) || PREVIEW_VERCEL.test(origin)
