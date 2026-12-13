import { Router } from 'express'
import Stripe from 'stripe'
import supabase from '../db.js'
import { usuarioDelToken, buscarContratoDelInquilino } from '../utils/auth.js'
import { fechaHonduras } from '../utils/fechas.js'

const router = Router()
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

router.post('/crear-sesion', async (req, res) => {
  try {
    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para pagar' })

    const { id_contrato, monto, titulo_propiedad } = req.body

    if (!id_contrato || !monto) {
      return res.status(400).json({ error: 'id_contrato y monto son obligatorios' })
    }

    const montoBase = Number(monto)
    if (!Number.isFinite(montoBase) || montoBase <= 0) {
      return res.status(400).json({ error: 'El monto debe ser mayor a cero' })
    }

    const contrato = await buscarContratoDelInquilino(user.id, id_contrato)
    if (!contrato) {
      return res.status(403).json({ error: 'Solo el inquilino de este contrato puede pagarlo' })
    }
    if (contrato.estado !== 'activo') {
      return res.status(409).json({ error: 'Este contrato ya no está activo' })
    }

    const { data: com, error: errCom } = await supabase.rpc('fn_calcular_comision', { p_monto: montoBase })
    if (errCom) return res.status(500).json({ error: errCom.message })
    const cargoServicio = Number(com?.[0]?.out_comision_inquilino || 0)
    const totalACobrar = Math.round((montoBase + cargoServicio) * 100) / 100

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: titulo_propiedad ? `Pago - ${titulo_propiedad}` : `Pago contrato #${id_contrato}`
          },
          unit_amount: Math.round(totalACobrar * 100)
        },
        quantity: 1
      }],
      metadata: {
        id_contrato: String(id_contrato),
        monto_base: String(montoBase),
        cargo_servicio: String(cargoServicio)
      },
      success_url: `${process.env.FRONTEND_URL}/mis-reservas?pago=exito&id_contrato=${id_contrato}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL}/mis-reservas?pago=cancelado`
    })

    res.json({ url: session.url })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/verificar-sesion', async (req, res) => {
  try {
    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para confirmar tu pago' })

    const { session_id } = req.body
    if (!session_id) return res.status(400).json({ error: 'session_id es obligatorio' })

    const session = await stripe.checkout.sessions.retrieve(session_id)

    // El contrato sale de Stripe, nunca de la petición
    const contrato = await buscarContratoDelInquilino(user.id, session.metadata?.id_contrato)
    if (!contrato) return res.status(403).json({ error: 'Este pago no corresponde a tu cuenta' })

    if (session.payment_status !== 'paid') {
      return res.status(400).json({ error: 'El pago no ha sido confirmado por Stripe' })
    }

    const montoBase = Number(session.metadata.monto_base)
    if (!Number.isFinite(montoBase) || montoBase <= 0) {
      return res.status(409).json({ error: 'Stripe cobró este pago, pero falta su monto en lempiras. Contacta a soporte.' })
    }

    // Recargar la página de retorno no debe registrar el pago otra vez
    const { data: previos, error: errorPrevios } = await supabase
      .from('pagos')
      .select('id_pago')
      .eq('metodo_pago', 'tarjeta')
      .eq('referencia', session.id)
      .limit(1)
    if (errorPrevios) return res.status(500).json({ error: errorPrevios.message })

    if (previos.length === 0) {
      const { error } = await supabase.rpc('fn_registrar_pago', {
        p_id_contrato: contrato.id_contrato,
        p_monto: montoBase,
        p_metodo_pago: 'tarjeta',
        p_referencia: session.id,
        p_fecha_pago: fechaHonduras()
      })
      if (error) return res.status(500).json({ error: error.message })
    }

    res.json({ confirmado: true, registrado: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router