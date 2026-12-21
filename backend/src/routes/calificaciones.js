import { Router } from 'express'
import supabase from '../db.js'
import { soloAdmin, soloConPerfil, buscarContratoDeLasPartes } from '../utils/auth.js'

const router = Router()

router.get('/', soloAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('calificaciones')
    .select('*, CONTRATOS:contratos(*)')
  if (error) return res.status(500).json({ error: error.message })
  res.json(data)
})

router.get('/:id', soloAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('calificaciones')
    .select('*, CONTRATOS:contratos(*)')
    .eq('id_calificacion', req.params.id)
    .single()
  if (error) return res.status(404).json({ error: 'Calificación no encontrada' })
  res.json(data)
})

const MAX_COMENTARIO = 1000
const YA_CALIFICADO = 'Ya calificaste este contrato'

// POST / — cada parte califica una vez un contrato terminado. tipo_autor sale de su papel en el contrato
router.post('/', soloConPerfil, async (req, res) => {
  const { id_contrato, puntuacion, comentario = null } = req.body
  if (!Number.isInteger(puntuacion) || puntuacion < 1 || puntuacion > 5) {
    return res.status(400).json({ error: 'La puntuación debe ser un número entero del 1 al 5' })
  }
  if (comentario !== null && typeof comentario !== 'string') {
    return res.status(400).json({ error: 'El comentario debe ser texto' })
  }
  const texto = comentario?.trim() || null
  if (texto && texto.length > MAX_COMENTARIO) {
    return res.status(400).json({ error: `El comentario no puede pasar de ${MAX_COMENTARIO} caracteres` })
  }

  try {
    const partes = await buscarContratoDeLasPartes(req.perfiles, id_contrato)
    if (!partes) return res.status(404).json({ error: 'Contrato no encontrado' })
    if (!['cancelado', 'finalizado'].includes(partes.contrato.estado)) {
      return res.status(409).json({ error: 'Solo se puede calificar un contrato terminado' })
    }

    const { count, error: errorPrevia } = await supabase
      .from('calificaciones')
      .select('id_calificacion', { count: 'exact', head: true })
      .eq('id_contrato', partes.contrato.id_contrato)
      .eq('tipo_autor', partes.rol)
    if (errorPrevia) throw new Error(errorPrevia.message)
    if (count > 0) return res.status(409).json({ error: YA_CALIFICADO })

    const { data, error } = await supabase
      .from('calificaciones')
      .insert([{ id_contrato: partes.contrato.id_contrato, tipo_autor: partes.rol, puntuacion, comentario: texto }])
      .select()
    // uk_contrato_tipo_autor: otra petición pudo calificar entre la consulta y el insert
    if (error?.code === '23505') return res.status(409).json({ error: YA_CALIFICADO })
    if (error) return res.status(500).json({ error: error.message })
    res.status(201).json(data[0])
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

router.delete('/:id', soloAdmin, async (req, res) => {
  const { error } = await supabase
    .from('calificaciones')
    .delete()
    .eq('id_calificacion', req.params.id)
  if (error) return res.status(500).json({ error: error.message })
  res.json({ message: 'Calificación eliminada correctamente' })
})

export default router
