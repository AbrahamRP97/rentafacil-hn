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
