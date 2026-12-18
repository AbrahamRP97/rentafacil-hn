import { Router } from 'express'
import supabase from '../db.js'
import { soloAdmin } from '../utils/auth.js'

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

router.post('/', async (req, res) => {
  const { data, error } = await supabase
    .from('calificaciones')
    .insert([req.body])
    .select()
  if (error) return res.status(500).json({ error: error.message })
  res.status(201).json(data[0])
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
