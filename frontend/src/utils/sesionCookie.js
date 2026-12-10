// Cookie indicadora de sesión: solo vale "1" y le permite a Vercel redirigir
// a /login las rutas privadas sin sesión. No es una medida de seguridad ni
// guarda tokens o datos del usuario; la protección real es el token en la API.
const NOMBRE = 'rf_sesion'
const ATRIBUTOS = 'Path=/; SameSite=Lax; Secure'
const TREINTA_DIAS = 2592000

export function marcarSesionCookie() {
  document.cookie = `${NOMBRE}=1; ${ATRIBUTOS}; Max-Age=${TREINTA_DIAS}`
}

export function borrarSesionCookie() {
  document.cookie = `${NOMBRE}=; ${ATRIBUTOS}; Max-Age=0`
}
