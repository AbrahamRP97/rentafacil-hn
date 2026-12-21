// usuario.rol es 'anfitrion' o 'inquilino'; en mensajes el remitente es 'propietario' o 'inquilino'
export const remitenteDe = (rol) => (rol === 'anfitrion' ? 'propietario' : 'inquilino')

const nombreCompleto = (persona) =>
  (persona ? [persona.nombre, persona.apellido].filter(Boolean).join(' ') || null : null)

// Nombre de la otra parte según la lista propia de conversaciones, que ya trae su nombre y apellido.
// Los ids de la URL llegan como texto. Si la lista no es un arreglo (respuesta inesperada), null
export function nombreOtraParte(conversaciones, idPropiedad, idOtro, rol) {
  if (!Array.isArray(conversaciones)) return null
  const esAnfitrion = rol === 'anfitrion'
  const conversacion = conversaciones.find(c =>
    c.id_propiedad === Number(idPropiedad) &&
    (esAnfitrion ? c.id_inquilino : c.id_propietario) === Number(idOtro))
  return nombreCompleto(esAnfitrion ? conversacion?.inquilino : conversacion?.propietario)
}

// Primer contacto del inquilino: el nombre del dueño, solo si la URL apunta de verdad al dueño de la propiedad
export const nombreDesdePropiedad = (propiedad, idOtro) =>
  (propiedad?.id_propietario === Number(idOtro) ? nombreCompleto(propiedad.PROPIETARIOS) : null)

// Depende de cómo redacta backend/src/routes/mensajes.js sus 400: solo los que empiezan por «El mensaje»
// (vacío, no es texto, demasiado largo) hablan de lo que escribió el usuario. Los demás (campos o ids de
// la conversación) no le dicen qué hacer, así que se cambian por un texto general
export function mensajeErrorEnvio(err) {
  const status = err.response?.status
  if (status === 400) {
    const delServidor = err.response.data?.error
    return typeof delServidor === 'string' && delServidor.startsWith('El mensaje')
      ? delServidor
      : 'No se pudo enviar el mensaje. Vuelve al centro de mensajes y abre la conversación de nuevo.'
  }
  if (status === 401) return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  if (status === 404) return 'No puedes escribir en esta conversación.'
  return 'No se pudo enviar el mensaje. Intenta de nuevo.'
}
