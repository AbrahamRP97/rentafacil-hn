import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import multer from 'multer'
import supabase from '../db.js'
import { soloInquilino, buscarContratoDelInquilino } from '../utils/auth.js'
import { tipoDeComprobante } from '../utils/tipoImagen.js'
import { leerArchivo } from '../utils/subidas.js'

const router = Router()

// MisReservas.jsx envía un archivo (comprobante) y un campo (id_contrato)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5, fieldSize: 1024 } // 5 MB máximo
})

const BUCKET = 'comprobantes-pago'

// POST /upload — el inquilino sube la captura de la transferencia de su contrato y recibe su URL pública.
// La sesión se comprueba antes de leer el archivo; el contrato, al terminar de leer el formulario
// (el id llega después del archivo) y antes de tocar Storage
router.post('/upload', soloInquilino, leerArchivo(upload, 'comprobante', 'El comprobante no puede pesar más de 5 MB'), async (req, res) => {
  try {
    const { id_contrato } = req.body
    const file = req.file

    if (!id_contrato) return res.status(400).json({ error: 'id_contrato es obligatorio' })

    const contrato = await buscarContratoDelInquilino(req.usuario.id, id_contrato)
    if (!contrato) return res.status(404).json({ error: 'Contrato no encontrado' })

    if (!file) return res.status(400).json({ error: 'No se recibió ningún archivo' })
    const tipo = tipoDeComprobante(file.buffer)
    if (!tipo) return res.status(400).json({ error: 'El comprobante debe ser una imagen JPG, PNG o WEBP, o un PDF' })

    const nombreArchivo = `contrato-${contrato.id_contrato}-${Date.now()}-${randomUUID()}.${tipo.extension}`

    const { error: errorSubida } = await supabase.storage
      .from(BUCKET)
      .upload(nombreArchivo, file.buffer, { contentType: tipo.contentType, upsert: false })

    if (errorSubida) {
      return res.status(500).json({ error: `Error al subir el comprobante: ${errorSubida.message}` })
    }

    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(nombreArchivo)
    res.status(201).json({ url: urlData.publicUrl })
  } catch (err) {
    res.status(500).json({ error: 'Error inesperado al procesar el comprobante' })
  }
})

export default router