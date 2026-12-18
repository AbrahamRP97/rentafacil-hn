import { Router } from 'express'
import supabase from '../db.js'
import { soloAdmin } from '../utils/auth.js'

const router = Router()

router.get('/', async (req, res) => {
  const { data, error } = await supabase
    .from('reservas')
    .select('*, PROPIEDADES:propiedades(*), INQUILINOS:inquilinos(*)')
  if (error) return res.status(500).json({ error: error.message })
  res.json(data)
})

router.get('/:id', soloAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('reservas')
    .select('*, PROPIEDADES:propiedades(*), INQUILINOS:inquilinos(*)')
    .eq('id_reserva', req.params.id)
    .single()
  if (error) return res.status(404).json({ error: 'Reserva no encontrada' })
  res.json(data)
})

router.post('/', async (req, res) => {
  const { data, error } = await supabase
    .from('reservas')
    .insert([req.body])
    .select()
  if (error) return res.status(500).json({ error: error.message })
  res.status(201).json(data[0])
})

// PUT /:id — solo rechaza reservas pendientes. Aprobar y cancelar se hace en transacciones.js
router.put('/:id', async (req, res) => {
  if (req.body.estado !== 'rechazada') {
    return res.status(400).json({ error: 'Aquí solo se puede rechazar una reserva' })
  }

  const { data, error } = await supabase
    .from('reservas')
    .update({ estado: 'rechazada' })
    .eq('id_reserva', req.params.id)
    .eq('estado', 'pendiente')
    .select()
  if (error) return res.status(500).json({ error: error.message })
  if (data.length === 0) return res.status(409).json({ error: 'Solo se puede rechazar una reserva pendiente' })
  res.json(data[0])
})

router.delete('/:id', soloAdmin, async (req, res) => {
  const { error } = await supabase
    .from('reservas')
    .delete()
    .eq('id_reserva', req.params.id)
  if (error) return res.status(500).json({ error: error.message })
  res.json({ message: 'Reserva eliminada correctamente' })
})

export default router
