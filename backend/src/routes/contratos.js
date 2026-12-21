import { Router } from 'express'
import supabase from '../db.js'
import {
  soloAdmin, soloInquilino, soloConPerfil, buscarContratoDelInquilino, buscarContratoDeLasPartes
} from '../utils/auth.js'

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

const CONTRATO_NO_ENCONTRADO = { error: 'Contrato no encontrado' }

// Lo que muestran ContratoDigital y ReciboPago, sin auth_user_id, fotos ni ids internos
const COLUMNAS_DOCUMENTO = `id_contrato, estado, fecha_inicio, fecha_fin, monto_mensual, monto_total, deposito,
  instrucciones_checkin, terminos_aceptados, nombre_firma, fecha_aceptacion, created_at,
  RESERVAS:reservas(
    INQUILINOS:inquilinos(nombre, apellido, dni, email, telefono),
    PROPIEDADES:propiedades(titulo, descripcion, tipo, habitaciones, banos, metros_cuadrados,
      UBICACIONES:ubicaciones(direccion, municipio, departamento),
      PROPIETARIOS:propietarios(nombre, apellido, dni, email, telefono)))`

// GET /:id/documento — el contrato con sus partes, solo para ellas. Sirve también si está cancelado o finalizado
router.get('/:id/documento', soloConPerfil, async (req, res) => {
  try {
    const partes = await buscarContratoDeLasPartes(req.perfiles, req.params.id)
    if (!partes) return res.status(404).json(CONTRATO_NO_ENCONTRADO)

    // Los datos personales se leen solo después de comprobar que eres parte
    const { data, error } = await supabase
      .from('contratos')
      .select(COLUMNAS_DOCUMENTO)
      .eq('id_contrato', partes.contrato.id_contrato)
      .maybeSingle()
    if (error) throw new Error(error.message)
    const { RESERVAS: reserva, ...contrato } = data || {}
    if (!reserva?.PROPIEDADES || !reserva.INQUILINOS) return res.status(404).json(CONTRATO_NO_ENCONTRADO)

    const { UBICACIONES: ubicacion, PROPIETARIOS: propietario, ...propiedad } = reserva.PROPIEDADES
    res.json({ rol: partes.rol, contrato, propiedad: { ...propiedad, ubicacion }, propietario, inquilino: reserva.INQUILINOS })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

router.post('/', soloAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('contratos')
    .insert([req.body])
    .select()
  if (error) return res.status(500).json({ error: error.message })
  res.status(201).json(data[0])
})

// PUT /:id — el inquilino firma su contrato activo, una sola vez. La fecha la pone el servidor.
// El contrato se cancela en transacciones.js
router.put('/:id', soloInquilino, async (req, res) => {
  const { terminos_aceptados, nombre_firma } = req.body
  const nombre = typeof nombre_firma === 'string' ? nombre_firma.trim() : ''
  // nombre_firma es varchar(200)
  if (terminos_aceptados !== true || !nombre || nombre.length > 200) {
    return res.status(400).json({ error: 'Acepta los términos y escribe tu nombre completo (máximo 200 caracteres)' })
  }

  try {
    const contrato = await buscarContratoDelInquilino(req.usuario.id, req.params.id)
    if (!contrato) return res.status(404).json({ error: 'Contrato no encontrado' })
    if (contrato.estado !== 'activo') {
      return res.status(409).json({ error: 'Solo se puede firmar un contrato activo' })
    }

    // terminos_aceptados es NOT NULL DEFAULT false: la condición deja fuera un contrato ya firmado
    const { data, error } = await supabase
      .from('contratos')
      .update({ terminos_aceptados: true, nombre_firma: nombre, fecha_aceptacion: new Date().toISOString() })
      .eq('id_contrato', contrato.id_contrato)
      .eq('terminos_aceptados', false)
      .select()
    if (error) return res.status(500).json({ error: error.message })
    if (data.length === 0) return res.status(409).json({ error: 'Este contrato ya está firmado' })
    res.json(data[0])
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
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
