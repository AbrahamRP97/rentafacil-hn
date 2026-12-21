import { Router } from 'express'
import supabase from '../db.js'
import { soloAdmin, soloPropietario, soloInquilino, buscarReservaDelPropietario } from '../utils/auth.js'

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

// AAAA-MM-DD y un día que existe: 2027-02-30 no pasa
const fechaValida = (valor) => {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const fecha = new Date(valor)
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(valor)
}

// POST / — el inquilino de la sesión pide una reserva. El inquilino y el estado los fija el servidor,
// y fn_calcular_precio aplica las mismas reglas de estancia que la cotización
router.post('/', soloInquilino, async (req, res) => {
  const { id_propiedad, fecha_inicio, fecha_fin } = req.body
  const idPropiedad = Number(id_propiedad)
  if (!Number.isInteger(idPropiedad) || idPropiedad <= 0) {
    return res.status(400).json({ error: 'id_propiedad no es válido' })
  }
  if (!fechaValida(fecha_inicio) || !fechaValida(fecha_fin)) {
    return res.status(400).json({ error: 'Las fechas deben tener el formato AAAA-MM-DD' })
  }
  // Igual que DetallePropiedad.jsx, fn_calcular_precio y chk_reserva_fechas
  if (fecha_fin <= fecha_inicio) {
    return res.status(400).json({ error: 'La fecha de salida debe ser posterior a la de entrada' })
  }

  try {
    const { data: propiedad, error: errorPropiedad } = await supabase
      .from('propiedades')
      .select('id_propiedad, archivada')
      .eq('id_propiedad', idPropiedad)
      .maybeSingle()
    if (errorPropiedad) throw new Error(errorPropiedad.message)
    if (!propiedad || propiedad.archivada) return res.status(404).json({ error: 'Propiedad no encontrada' })

    const { error: errorPrecio } = await supabase.rpc('fn_calcular_precio', {
      p_id_propiedad: idPropiedad,
      p_fecha_inicio: fecha_inicio,
      p_fecha_fin: fecha_fin
    })
    if (errorPrecio) return res.status(400).json({ error: errorPrecio.message })

    // Inclusivo, como el calendario de DetallePropiedad.jsx y aprobar-reserva: tocar el mismo día también es cruce
    const { count: cruces, error: errorCruces } = await supabase
      .from('reservas')
      .select('id_reserva', { count: 'exact', head: true })
      .eq('id_propiedad', idPropiedad)
      .eq('estado', 'aprobada')
      .lte('fecha_inicio', fecha_fin)
      .gte('fecha_fin', fecha_inicio)
    if (errorCruces) throw new Error(errorCruces.message)
    if (cruces > 0) {
      return res.status(409).json({ error: 'Estas fechas se cruzan con una reserva ya aprobada de esta propiedad' })
    }

    const { data, error } = await supabase
      .from('reservas')
      .insert([{
        id_propiedad: idPropiedad,
        id_inquilino: req.inquilino.id_inquilino,
        fecha_inicio,
        fecha_fin,
        estado: 'pendiente'
      }])
      .select()
    if (error) return res.status(500).json({ error: error.message })
    res.status(201).json(data[0])
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// PUT /:id — solo rechaza reservas pendientes, y solo el dueño de la propiedad. Aprobar y cancelar
// se hace en transacciones.js
router.put('/:id', soloPropietario, async (req, res) => {
  if (req.body.estado !== 'rechazada') {
    return res.status(400).json({ error: 'Aquí solo se puede rechazar una reserva' })
  }

  try {
    const reserva = await buscarReservaDelPropietario(req.propietario.id_propietario, req.params.id)
    if (!reserva) return res.status(404).json({ error: 'Reserva no encontrada' })

    const { data, error } = await supabase
      .from('reservas')
      .update({ estado: 'rechazada' })
      .eq('id_reserva', reserva.id_reserva)
      .eq('estado', 'pendiente')
      .select()
    if (error) return res.status(500).json({ error: error.message })
    if (data.length === 0) return res.status(409).json({ error: 'Solo se puede rechazar una reserva pendiente' })
    res.json(data[0])
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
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
