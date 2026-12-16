import { Router } from 'express'
import supabase from '../db.js'
import { soloAdmin } from '../utils/auth.js'

const router = Router()

router.get('/', async (req, res) => {
  const { data, error } = await supabase
    .from('contratos')
    .select('*, RESERVAS:reservas(*)')
  if (error) return res.status(500).json({ error: error.message })
  res.json(data)
})

router.get('/:id', async (req, res) => {
  const { data, error } = await supabase
    .from('contratos')
    .select('*, RESERVAS:reservas(*), CALIFICACIONES:calificaciones(*)')
    .eq('id_contrato', req.params.id)
    .single()
  if (error) return res.status(404).json({ error: 'Contrato no encontrado' })
  res.json(data)
})

router.post('/', soloAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('contratos')
    .insert([req.body])
    .select()
  if (error) return res.status(500).json({ error: error.message })
  res.status(201).json(data[0])
})

// PUT /:id — solo los datos de la firma. El contrato se cancela en transacciones.js y su reserva no cambia
router.put('/:id', async (req, res) => {
  const { terminos_aceptados, fecha_aceptacion, nombre_firma } = req.body
  const cambios = Object.fromEntries(
    Object.entries({ terminos_aceptados, fecha_aceptacion, nombre_firma }).filter(([, valor]) => valor !== undefined)
  )
  if (Object.keys(cambios).length === 0) {
    return res.status(400).json({ error: 'No hay cambios para guardar' })
  }

  const { data, error } = await supabase
    .from('contratos')
    .update(cambios)
    .eq('id_contrato', req.params.id)
    .select()
  if (error) return res.status(500).json({ error: error.message })
  res.json(data[0])
})

router.delete('/:id', soloAdmin, async (req, res) => {
  const { error } = await supabase
    .from('contratos')
    .delete()
    .eq('id_contrato', req.params.id)
  if (error) return res.status(500).json({ error: error.message })
  res.json({ message: 'Contrato eliminado correctamente' })
})

export default router
