import { Router } from 'express'
import supabase from '../db.js'
import {
  usuarioDelToken, buscarPropietarioPorAuth, soloPropietario, buscarPropiedadDelPropietario, ubicacionUsablePor, idValido
} from '../utils/auth.js'
import { fechaHonduras } from '../utils/fechas.js'

const router = Router()

export const SELECT = '*, UBICACIONES:ubicaciones(*), PROPIETARIOS:propietarios(*), IMAGENES_PROPIEDAD:imagenes_propiedad(*)'
const BUCKET = 'imagenes-propiedades'
// El dueño no cambia, archivar se hace vía DELETE y el estado lo actualiza la base al aprobar o cancelar
const CAMPOS_EDITABLES = [
  'id_ubicacion', 'titulo', 'descripcion', 'tipo', 'precio_mensual', 'habitaciones', 'banos',
  'metros_cuadrados', 'acepta_estadias_cortas', 'estancia_minima_noches'
]

router.get('/', async (req, res) => {
  const { data, error } = await supabase
    .from('propiedades')
    .select(SELECT)
    .eq('archivada', false)
  if (error) return res.status(500).json({ error: error.message })
  res.json(data)
})

router.get('/:id', async (req, res) => {
  const { data, error } = await supabase
    .from('propiedades')
    .select(SELECT)
    .eq('id_propiedad', req.params.id)
    .single()
  if (error) return res.status(404).json({ error: 'Propiedad no encontrada' })
  res.json(data)
})

const camposEnviados = (cuerpo) => Object.fromEntries(
  CAMPOS_EDITABLES.filter(campo => cuerpo[campo] !== undefined).map(campo => [campo, cuerpo[campo]])
)

const UBICACION_NO_ENCONTRADA = { error: 'Ubicación no encontrada' }
const PROPIEDAD_NO_ENCONTRADA = { error: 'Propiedad no encontrada' }

// Mismos estados que bloquean en CalendarioDisponibilidad.jsx
const ESTADOS_OCUPADOS = ['pendiente', 'aprobada']

// GET /:id/ocupacion — pública: lo justo para pintar el calendario, sin datos de quién reservó
router.get('/:id/ocupacion', async (req, res) => {
  try {
    const id = idValido(req.params.id)
    if (!id) return res.status(404).json(PROPIEDAD_NO_ENCONTRADA)

    const { data: prop, error } = await supabase
      .from('propiedades')
      .select('archivada')
      .eq('id_propiedad', id)
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (!prop || prop.archivada) return res.status(404).json(PROPIEDAD_NO_ENCONTRADA)

    // Las ya terminadas no salen: el calendario pinta los días pasados sin mirar reservas
    const { data, error: errorReservas } = await supabase
      .from('reservas')
      .select('fecha_inicio, fecha_fin, estado')
      .eq('id_propiedad', id)
      .in('estado', ESTADOS_OCUPADOS)
      .gte('fecha_fin', fechaHonduras())
      .order('fecha_inicio', { ascending: true })
    if (errorReservas) throw new Error(errorReservas.message)
    res.json(data)
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// POST — el dueño sale de la sesión; estado y archivada los fija el servidor
router.post('/', soloPropietario, async (req, res) => {
  try {
    const campos = camposEnviados(req.body)
    if (campos.id_ubicacion === undefined || campos.id_ubicacion === null) {
      return res.status(400).json({ error: 'id_ubicacion es obligatorio' })
    }

    const { id_propietario } = req.propietario
    if (!(await ubicacionUsablePor(id_propietario, campos.id_ubicacion))) {
      return res.status(404).json(UBICACION_NO_ENCONTRADA)
    }

    const { data, error } = await supabase
      .from('propiedades')
      .insert([{ ...campos, id_propietario, estado: 'disponible', archivada: false }])
      .select()
    if (error) return res.status(500).json({ error: error.message })
    res.status(201).json(data[0])
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

router.put('/:id', soloPropietario, async (req, res) => {
  try {
    const cambios = camposEnviados(req.body)
    if (Object.keys(cambios).length === 0) {
      return res.status(400).json({ error: 'No hay cambios para guardar' })
    }

    const { id_propietario } = req.propietario
    const prop = await buscarPropiedadDelPropietario(id_propietario, req.params.id)
    if (!prop) return res.status(404).json(PROPIEDAD_NO_ENCONTRADA)

    // El panel reenvía siempre la ubicación actual: solo se comprueba si cambia, porque hay
    // datos antiguos con ubicaciones compartidas entre dueños
    const cambiaUbicacion = 'id_ubicacion' in cambios && Number(cambios.id_ubicacion) !== prop.id_ubicacion
    if (cambiaUbicacion && !(await ubicacionUsablePor(id_propietario, cambios.id_ubicacion))) {
      return res.status(404).json(UBICACION_NO_ENCONTRADA)
    }

    const { data, error } = await supabase
      .from('propiedades')
      .update(cambios)
      .eq('id_propiedad', prop.id_propiedad)
      .select()
    if (error) return res.status(500).json({ error: error.message })
    res.json(data[0])
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// DELETE /:id — elimina la propiedad del listado.
router.delete('/:id', async (req, res) => {
  try {
    const id = req.params.id

    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para eliminar propiedades' })

    const { data: prop, error: errProp } = await supabase
      .from('propiedades')
      .select('id_propiedad, id_propietario, id_ubicacion, archivada')
      .eq('id_propiedad', id)
      .maybeSingle()
    if (errProp) return res.status(500).json({ error: errProp.message })
    if (!prop) return res.status(404).json({ error: 'Propiedad no encontrada' })

    const { data: dueno } = await buscarPropietarioPorAuth(user.id, 'id_propietario')
    if (!dueno || dueno.id_propietario !== prop.id_propietario) {
      return res.status(403).json({ error: 'Solo el propietario puede eliminar esta propiedad' })
    }

    const { data: reservas, error: errRes } = await supabase
      .from('reservas')
      .select('id_reserva, estado')
      .eq('id_propiedad', id)
    if (errRes) return res.status(500).json({ error: errRes.message })

    const idsReservas = (reservas || []).map(r => r.id_reserva)
    const pendientes = (reservas || []).some(r => ['pendiente', 'aprobada'].includes(r.estado))

    let contratoActivo = false
    if (idsReservas.length > 0) {
      const { data: contratos, error: errCon } = await supabase
        .from('contratos')
        .select('id_contrato, estado')
        .in('id_reserva', idsReservas)
      if (errCon) return res.status(500).json({ error: errCon.message })
      contratoActivo = (contratos || []).some(c => c.estado === 'activo')
    }

    if (pendientes || contratoActivo) {
      return res.status(409).json({
        error: 'Esta propiedad tiene reservas pendientes o contratos activos. Resuélvelos o cancélalos antes de eliminarla.'
      })
    }

    if (idsReservas.length > 0) {
      const { error } = await supabase
        .from('propiedades')
        .update({ archivada: true })
        .eq('id_propiedad', id)
      if (error) return res.status(500).json({ error: error.message })
      return res.json({ message: 'Propiedad archivada. Ya no aparece en el sitio y su historial se conserva.', accion: 'archivada' })
    }

    const { data: imagenes } = await supabase
      .from('imagenes_propiedad')
      .select('url_imagen')
      .eq('id_propiedad', id)
    const rutas = (imagenes || [])
      .map(i => (i.url_imagen || '').split(`/${BUCKET}/`)[1])
      .filter(Boolean)
      .map(r => decodeURIComponent(r.split('?')[0]))
    if (rutas.length > 0) await supabase.storage.from(BUCKET).remove(rutas)

    const { error: errDel } = await supabase
      .from('propiedades')
      .delete()
      .eq('id_propiedad', id)
    if (errDel) return res.status(500).json({ error: errDel.message })

    // La ubicación se borra solo si ninguna otra propiedad la usa
    if (prop.id_ubicacion) {
      const { count } = await supabase
        .from('propiedades')
        .select('id_propiedad', { count: 'exact', head: true })
        .eq('id_ubicacion', prop.id_ubicacion)
      if (!count) await supabase.from('ubicaciones').delete().eq('id_ubicacion', prop.id_ubicacion)
    }

    res.json({ message: 'Propiedad eliminada correctamente', accion: 'eliminada' })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

export default router