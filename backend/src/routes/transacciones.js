import { Router } from 'express'
import supabase from '../db.js'
import {
  usuarioDelToken, buscarContratoDelInquilino, soloPropietario, buscarReservaDelPropietario,
  soloConPerfil, buscarContratoDeLasPartes
} from '../utils/auth.js'
import { fechaHonduras } from '../utils/fechas.js'

const router = Router()

// La tarjeta no entra aquí: ese pago lo registra pagosStripe.js cuando Stripe confirma el cobro
const METODOS_MANUALES = ['efectivo', 'transferencia']
// contratos.deposito es numeric(10,2)
const DEPOSITO_MAXIMO = 99999999.99
const MAX_INSTRUCCIONES = 2000

router.get('/config-comisiones', async (req, res) => {
  const { data, error } = await supabase
    .from('config_comisiones')
    .select('pct_propietario, pct_inquilino')
    .eq('id', 1)
    .maybeSingle()
  if (error) return res.status(500).json({ error: error.message })
  res.json(data || { pct_propietario: 0, pct_inquilino: 0 })
})

// Valida depósito e instrucciones de aprobar-reserva. Devuelve { error } o los valores normalizados
function validarAprobacion({ deposito = null, instrucciones_checkin = null }) {
  let montoDeposito = null
  if (deposito !== null && deposito !== '') {
    montoDeposito = typeof deposito === 'number' || typeof deposito === 'string' ? Number(deposito) : Number.NaN
    if (!Number.isFinite(montoDeposito) || montoDeposito < 0 || montoDeposito > DEPOSITO_MAXIMO) {
      return { error: 'El depósito debe ser un número entre 0 y 99,999,999.99' }
    }
  }

  if (instrucciones_checkin !== null && typeof instrucciones_checkin !== 'string') {
    return { error: 'Las instrucciones de check-in deben ser texto' }
  }
  const instrucciones = instrucciones_checkin?.trim() || null
  if (instrucciones && instrucciones.length > MAX_INSTRUCCIONES) {
    return { error: `Las instrucciones de check-in no pueden pasar de ${MAX_INSTRUCCIONES} caracteres` }
  }
  return { deposito: montoDeposito, instrucciones }
}

router.post('/aprobar-reserva', soloPropietario, async (req, res) => {
  const { id_reserva } = req.body

  if (!id_reserva) {
    return res.status(400).json({ error: 'id_reserva es obligatorio' })
  }
  const validado = validarAprobacion(req.body)
  if (validado.error) return res.status(400).json({ error: validado.error })

  try {
    const reserva = await buscarReservaDelPropietario(req.propietario.id_propietario, id_reserva)
    if (!reserva) return res.status(404).json({ error: 'Reserva no encontrada' })

    // Inclusivo, como el calendario de DetallePropiedad.jsx: tocar el mismo día también es cruce
    const { data: cruces, error: errorCruces } = await supabase
      .from('reservas')
      .select('id_reserva')
      .eq('id_propiedad', reserva.id_propiedad)
      .eq('estado', 'aprobada')
      .neq('id_reserva', reserva.id_reserva)
      .lte('fecha_inicio', reserva.fecha_fin)
      .gte('fecha_fin', reserva.fecha_inicio)
    if (errorCruces) throw new Error(errorCruces.message)
    if (cruces.length > 0) {
      return res.status(409).json({ error: 'Estas fechas se cruzan con una reserva ya aprobada de esta propiedad' })
    }

    const { data, error } = await supabase.rpc('fn_aprobar_reserva', {
      p_id_reserva: reserva.id_reserva,
      p_deposito: validado.deposito,
      p_instrucciones_checkin: validado.instrucciones
    })

    if (error) return res.status(400).json({ error: error.message })
    res.json(data[0])
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

router.post('/registrar-pago', async (req, res) => {
  try {
    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para registrar pagos' })

    const { id_contrato, monto, metodo_pago, referencia = null } = req.body

    if (!id_contrato || !monto || !metodo_pago) {
      return res.status(400).json({
        error: 'id_contrato, monto y metodo_pago son obligatorios'
      })
    }
    if (!METODOS_MANUALES.includes(metodo_pago)) {
      return res.status(400).json({ error: 'Aquí solo se registran pagos en efectivo o por transferencia' })
    }

    const contrato = await buscarContratoDelInquilino(user.id, id_contrato)
    if (!contrato) {
      return res.status(403).json({ error: 'Solo el inquilino de este contrato puede registrar pagos' })
    }

    const { data, error } = await supabase.rpc('fn_registrar_pago', {
      p_id_contrato: contrato.id_contrato,
      p_monto: Number(monto),
      p_metodo_pago: metodo_pago,
      p_referencia: referencia,
      p_fecha_pago: fechaHonduras()
    })
    if (error) return res.status(400).json({ error: error.message })
    res.status(201).json(data[0])
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

router.post('/resolver-pago-efectivo', async (req, res) => {
  const user = await usuarioDelToken(req)
  if (!user) return res.status(401).json({ error: 'Inicia sesión para confirmar pagos' })

  const { id_pago, aceptar, nota = null } = req.body
  if (!id_pago || typeof aceptar !== 'boolean') {
    return res.status(400).json({ error: 'id_pago y aceptar (true/false) son obligatorios' })
  }

  const { data, error } = await supabase.rpc('fn_resolver_pago_efectivo', {
    p_id_pago: Number(id_pago),
    p_auth_user_id: user.id,
    p_aceptar: aceptar,
    p_nota: nota ? String(nota).trim().slice(0, 300) : null
  })

  if (error) {
    const status = /Solo el propietario/.test(error.message) ? 403 : 400
    return res.status(status).json({ error: error.message })
  }
  res.json(data[0])
})

// Lo cancela cualquiera de las dos partes del contrato
router.post('/cancelar-contrato', soloConPerfil, async (req, res) => {
  const { id_contrato } = req.body

  if (!id_contrato) {
    return res.status(400).json({ error: 'id_contrato es obligatorio' })
  }

  try {
    const partes = await buscarContratoDeLasPartes(req.perfiles, id_contrato)
    if (!partes) return res.status(404).json({ error: 'Contrato no encontrado' })
    if (partes.contrato.estado === 'cancelado') {
      return res.status(409).json({ error: 'Este contrato ya está cancelado' })
    }

    const { data, error } = await supabase.rpc('fn_cancelar_contrato', {
      p_id_contrato: partes.contrato.id_contrato
    })

    if (error) return res.status(400).json({ error: error.message })
    res.json(data[0])
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

export default router