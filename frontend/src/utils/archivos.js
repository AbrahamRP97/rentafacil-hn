const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp']
const EXTENSIONES_IMAGEN = ['jpg', 'jpeg', 'png', 'webp']

// Algunos navegadores dejan type vacío: entonces decide la extensión del nombre
function tipoAceptado(archivo) {
  if (archivo.type) return TIPOS_IMAGEN.includes(archivo.type)
  const partes = archivo.name.split('.')
  return partes.length > 1 && EXTENSIONES_IMAGEN.includes(partes.pop().toLowerCase())
}

// Mismas reglas que el servidor. Devuelve null si todas sirven, o el error del primer archivo que no.
// El servidor revisa además el contenido real, así que un archivo renombrado puede pasar aquí y fallar allá
export function validarImagenes(archivos, { maxMB = 5 } = {}) {
  for (const archivo of archivos) {
    if (!tipoAceptado(archivo)) return `${archivo.name}: solo se aceptan JPG, PNG o WEBP`
    if (archivo.size > maxMB * 1024 * 1024) return `${archivo.name}: pesa más de ${maxMB} MB`
  }
  return null
}

// Archivos que no se subieron, a partir de los resultados de Promise.allSettled (en el mismo orden)
export const fallosDeSubida = (archivos, resultados) =>
  resultados.flatMap((resultado, i) => (resultado.status === 'rejected'
    ? [{ nombre: archivos[i].name, motivo: resultado.reason?.response?.data?.error || 'no se pudo subir' }]
    : []))

export const avisoImagenesFallidas = (fallos) => {
  if (fallos.length === 0) return null
  const detalle = fallos.map(f => `${f.nombre}: ${f.motivo}`).join('; ')
  return `La propiedad se creó, pero no se pudieron subir algunas imágenes: ${detalle}. Puedes agregarlas desde «Gestionar Imagenes».`
}
