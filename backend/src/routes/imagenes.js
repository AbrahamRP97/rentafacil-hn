import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import multer from 'multer'
import supabase from '../db.js'
import { soloAdmin, soloPropietario, buscarPropiedadDelPropietario } from '../utils/auth.js'
import { tipoDeImagen } from '../utils/tipoImagen.js'

const router = Router()

// El panel envía un archivo (imagen) y dos campos (id_propiedad y es_portada)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5, fieldSize: 1024 } // 5 MB por imagen
})

const BUCKET = 'imagenes-propiedades'
const IMAGEN_NO_ENCONTRADA = { error: 'Imagen no encontrada' }

// Imagen solo si es de una propiedad del propietario. Ajena o inexistente: null en ambos casos
async function buscarImagenDelPropietario(idPropietario, idImagen) {
  const id = Number(idImagen)
  if (!Number.isInteger(id) || id <= 0) return null
  const { data: imagen, error } = await supabase
    .from('imagenes_propiedad')
    .select('id_imagen, id_propiedad')
    .eq('id_imagen', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!imagen) return null
  return (await buscarPropiedadDelPropietario(idPropietario, imagen.id_propiedad)) ? imagen : null
}

// Multer con errores en JSON: sin esto, un archivo demasiado grande da un 500 en HTML
function leerFormulario(req, res, next) {
  upload.single('imagen')(req, res, (err) => {
    if (err) {
      const grande = err.code === 'LIMIT_FILE_SIZE'
      return res.status(grande ? 413 : 400).json({
        error: grande ? 'La imagen no puede pesar más de 5 MB' : 'No se pudo leer el formulario'
      })
    }
    next()
  })
}

// GET — obtener imágenes de una propiedad
router.get('/:id_propiedad', async (req, res) => {
  const { data, error } = await supabase
    .from('imagenes_propiedad')
    .select('*')
    .eq('id_propiedad', req.params.id_propiedad)

  if (error) return res.status(500).json({ error: error.message })
  res.json(data)
})

// POST — registrar una imagen a partir de una URL (se mantiene por compatibilidad)
router.post('/', soloAdmin, async (req, res) => {
  const { id_propiedad, url_imagen, es_portada } = req.body

  if (!id_propiedad || !url_imagen) {
    return res.status(400).json({ error: 'id_propiedad y url_imagen son obligatorios' })
  }

  const { data, error } = await supabase
    .from('imagenes_propiedad')
    .insert([{ id_propiedad, url_imagen, es_portada: es_portada || false }])
    .select()

  if (error) return res.status(500).json({ error: error.message })
  res.status(201).json(data[0])
})

// POST /upload — subir UN archivo real. El frontend llama esta ruta una vez por
// cada archivo seleccionado (en paralelo) para soportar selección múltiple.
// La sesión y el rol se comprueban antes de leer el archivo; la propiedad, al terminar de leer el
// formulario (el panel envía id_propiedad después del archivo) y antes de tocar Storage
router.post('/upload', soloPropietario, leerFormulario, async (req, res) => {
  try {
    const { es_portada } = req.body
    const file = req.file

    if (!req.body.id_propiedad) return res.status(400).json({ error: 'id_propiedad es obligatorio' })

    const prop = await buscarPropiedadDelPropietario(req.propietario.id_propietario, req.body.id_propiedad)
    if (!prop) return res.status(404).json({ error: 'Propiedad no encontrada' })

    if (!file) return res.status(400).json({ error: 'No se recibió ningún archivo' })
    const tipo = tipoDeImagen(file.buffer)
    if (!tipo) return res.status(400).json({ error: 'La imagen debe ser JPG, PNG o WEBP' })

    const id_propiedad = prop.id_propiedad
    const nombreArchivo = `propiedad-${id_propiedad}-${Date.now()}-${randomUUID()}.${tipo.extension}`

    const { error: errorSubida } = await supabase.storage
      .from(BUCKET)
      .upload(nombreArchivo, file.buffer, { contentType: tipo.contentType, upsert: false })

    if (errorSubida) {
      return res.status(500).json({ error: `Error al subir el archivo: ${errorSubida.message}` })
    }

    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(nombreArchivo)
    const url_imagen = urlData.publicUrl
    const esPortadaBool = es_portada === 'true' || es_portada === true

    // Si esta imagen va a ser la portada, primero se desmarca cualquier otra portada existente
    if (esPortadaBool) {
      await supabase
        .from('imagenes_propiedad')
        .update({ es_portada: false })
        .eq('id_propiedad', id_propiedad)
    }

    const { data, error } = await supabase
      .from('imagenes_propiedad')
      .insert([{ id_propiedad, url_imagen, es_portada: esPortadaBool }])
      .select()

    if (error) return res.status(500).json({ error: error.message })
    res.status(201).json(data[0])
  } catch (err) {
    res.status(500).json({ error: 'Error inesperado al procesar la imagen' })
  }
})

// PUT /:id_imagen/portada — marcar una imagen existente como portada
router.put('/:id_imagen/portada', soloPropietario, async (req, res) => {
  try {
    const imagen = await buscarImagenDelPropietario(req.propietario.id_propietario, req.params.id_imagen)
    if (!imagen) return res.status(404).json(IMAGEN_NO_ENCONTRADA)

    await supabase
      .from('imagenes_propiedad')
      .update({ es_portada: false })
      .eq('id_propiedad', imagen.id_propiedad)

    const { data, error } = await supabase
      .from('imagenes_propiedad')
      .update({ es_portada: true })
      .eq('id_imagen', imagen.id_imagen)
      .select()

    if (error) return res.status(500).json({ error: error.message })
    res.json(data[0])
  } catch (err) {
    res.status(500).json({ error: 'Error inesperado al marcar la portada' })
  }
})

// DELETE — eliminar una imagen
router.delete('/:id_imagen', soloPropietario, async (req, res) => {
  try {
    const imagen = await buscarImagenDelPropietario(req.propietario.id_propietario, req.params.id_imagen)
    if (!imagen) return res.status(404).json(IMAGEN_NO_ENCONTRADA)

    const { error } = await supabase
      .from('imagenes_propiedad')
      .delete()
      .eq('id_imagen', imagen.id_imagen)

    if (error) return res.status(500).json({ error: error.message })
    res.json({ message: 'Imagen eliminada correctamente' })
  } catch (err) {
    res.status(500).json({ error: 'Error inesperado al eliminar la imagen' })
  }
})

export default router