import { Router } from 'express'
import supabase from '../db.js'
import { usuarioDelToken, soloAdmin, buscarPropietarioPorAuth, buscarInquilinoPorAuth } from '../utils/auth.js'

const router = Router()

function datosOError({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

// Ids de los contratos donde el usuario es el inquilino o el propietario
async function idsContratosDelUsuario(authUserId) {
  const [inquilino, propietario] = (await Promise.all([
    buscarInquilinoPorAuth(authUserId, 'id_inquilino'),
    buscarPropietarioPorAuth(authUserId, 'id_propietario')
  ])).map(datosOError)

  const reservas = []
  if (inquilino) {
    reservas.push(...datosOError(await supabase
      .from('reservas').select('id_reserva').eq('id_inquilino', inquilino.id_inquilino)))
  }
  if (propietario) {
    const propiedades = datosOError(await supabase
      .from('propiedades').select('id_propiedad').eq('id_propietario', propietario.id_propietario))
    if (propiedades.length > 0) {
      reservas.push(...datosOError(await supabase
        .from('reservas').select('id_reserva').in('id_propiedad', propiedades.map(p => p.id_propiedad))))
    }
  }
  if (reservas.length === 0) return []

  const contratos = datosOError(await supabase
    .from('contratos').select('id_contrato').in('id_reserva', reservas.map(r => r.id_reserva)))
  return contratos.map(c => c.id_contrato)
}

// GET /api/pagos — solo los pagos de los contratos del usuario
router.get('/', async (req, res) => {
  try {
    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para ver tus pagos' })

    const ids = await idsContratosDelUsuario(user.id)
    if (ids.length === 0) return res.json([])

    const { data, error } = await supabase
      .from('pagos')
      .select('*, CONTRATOS:contratos(*)')
      .in('id_contrato', ids)
    if (error) return res.status(500).json({ error: error.message })
    res.json(data)
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

router.get('/:id', async (req, res) => {
  try {
    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para ver tus pagos' })

    const { data, error } = await supabase
      .from('pagos')
      .select('*, CONTRATOS:contratos(*)')
      .eq('id_pago', req.params.id)
      .single()
    const ids = error ? [] : await idsContratosDelUsuario(user.id)
    if (error || !ids.includes(data.id_contrato)) {
      return res.status(404).json({ error: 'Pago no encontrado' })
    }
    res.json(data)
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

router.post('/', soloAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('pagos')
    .insert([req.body])
    .select()
  if (error) return res.status(500).json({ error: error.message })
  res.status(201).json(data[0])
})

router.put('/:id', soloAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('pagos')
    .update(req.body)
    .eq('id_pago', req.params.id)
    .select()
  if (error) return res.status(500).json({ error: error.message })
  res.json(data[0])
})

router.delete('/:id', soloAdmin, async (req, res) => {
  const { error } = await supabase
    .from('pagos')
    .delete()
    .eq('id_pago', req.params.id)
  if (error) return res.status(500).json({ error: error.message })
  res.json({ message: 'Pago eliminado correctamente' })
})

export default router
