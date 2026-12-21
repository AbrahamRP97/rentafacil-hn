// Middleware que lee un solo archivo del campo indicado con Multer y responde los errores en JSON:
// sin esto, un archivo demasiado grande da un 500 en HTML
export function leerArchivo(upload, campo, mensajeGrande) {
  return (req, res, next) => {
    upload.single(campo)(req, res, (err) => {
      if (err) {
        const grande = err.code === 'LIMIT_FILE_SIZE'
        return res.status(grande ? 413 : 400).json({
          error: grande ? mensajeGrande : 'No se pudo leer el formulario'
        })
      }
      next()
    })
  }
}
