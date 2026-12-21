// usuario.rol es 'anfitrion' o 'inquilino'; en mensajes el remitente es 'propietario' o 'inquilino'
export const remitenteDe = (rol) => (rol === 'anfitrion' ? 'propietario' : 'inquilino')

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
