import { Router } from 'express'
import supabase from '../db.js'
import { soloPropietario, soloInquilino, soloConPerfil, idValido } from '../utils/auth.js'

const router = Router()

// La misma respuesta si la conversación es ajena o no existe
const NO_ENCONTRADA = { error: 'Conversación no encontrada' }

// Papel del usuario en la conversación, según los perfiles de soloConPerfil. Primero inquilino,
// como buscarContratoDeLasPartes
function papelEnConversacion(perfiles, idPropietario, idInquilino) {
  if (perfiles.inquilino && perfiles.inquilino.id_inquilino === idInquilino) return 'inquilino'
  if (perfiles.propietario && perfiles.propietario.id_propietario === idPropietario) return 'propietario'
  return null
}

// Conversaciones de una de las partes, una por propiedad y contraparte, de la más reciente a la más
// antigua. De la propiedad y de la otra parte solo trae lo que muestra el centro de mensajes
async function listarConversaciones(res, columnaPropia, idPropio, otro) {
  const idOtro = `id_${otro}`
  const alias = `${otro.toUpperCase()}S`
  const { data, error } = await supabase
    .from('mensajes')
    .select(`id_propiedad, id_propietario, id_inquilino, remitente, contenido, leido, created_at, PROPIEDADES:propiedades(titulo), ${alias}:${otro}s(nombre, apellido)`)
    .eq(columnaPropia, idPropio)
    .order('created_at', { ascending: true })

  if (error) return res.status(500).json({ error: error.message })

  const grupos = {}
  for (const m of data) {
    const clave = `${m.id_propiedad}-${m[idOtro]}`
    if (!grupos[clave]) {
      grupos[clave] = {
        id_propiedad: m.id_propiedad,
        [idOtro]: m[idOtro],
        propiedad: m.PROPIEDADES,
        [otro]: m[alias],
        ultimo_mensaje: null,
        no_leidos: 0
      }
    }
    grupos[clave].ultimo_mensaje = { remitente: m.remitente, contenido: m.contenido, created_at: m.created_at }
    if (!m.leido && m.remitente === otro) grupos[clave].no_leidos++
  }

  res.json(Object.values(grupos).sort((a, b) =>
    new Date(b.ultimo_mensaje.created_at) - new Date(a.ultimo_mensaje.created_at)
  ))
}

// Solo las propias: otro id, uno inválido o uno inexistente dan el mismo 404
router.get('/conversaciones/propietario/:id_propietario', soloPropietario, (req, res) => {
  const { id_propietario } = req.propietario
  if (idValido(req.params.id_propietario) !== id_propietario) return res.status(404).json(NO_ENCONTRADA)
  return listarConversaciones(res, 'id_propietario', id_propietario, 'inquilino')
})

router.get('/conversaciones/inquilino/:id_inquilino', soloInquilino, (req, res) => {
  const { id_inquilino } = req.inquilino
  if (idValido(req.params.id_inquilino) !== id_inquilino) return res.status(404).json(NO_ENCONTRADA)
  return listarConversaciones(res, 'id_inquilino', id_inquilino, 'propietario')
})

// Lo que usa el chat de cada mensaje: el historial y la respuesta al enviar
const COLUMNAS_CHAT = 'id_mensaje, remitente, contenido, leido, created_at'
// El aviso de aprobación suma unos 250 caracteres a las instrucciones de check-in, que admiten 2000
const MAX_CONTENIDO = 4000
const IDS_INVALIDOS = { error: 'Los datos de la conversación no son válidos' }

// Los ids de la conversación (de la URL o del cuerpo, con los mismos nombres), o null si alguno no es válido
function idsConversacion({ id_propiedad, id_propietario, id_inquilino }) {
  const ids = { idPropiedad: idValido(id_propiedad), idPropietario: idValido(id_propietario), idInquilino: idValido(id_inquilino) }
  return Object.values(ids).every(Boolean) ? ids : null
}

// Filtra una consulta de mensajes a esa conversación
const deLaConversacion = (consulta, { idPropiedad, idPropietario, idInquilino }) => consulta
  .eq('id_propiedad', idPropiedad)
  .eq('id_propietario', idPropietario)
  .eq('id_inquilino', idInquilino)

// Ya se escribieron en esta conversación, o el inquilino tiene alguna reserva de la propiedad (cualquier estado)
async function hayRelacion(ids) {
  const { count: mensajes, error } = await deLaConversacion(
    supabase.from('mensajes').select('id_mensaje', { count: 'exact', head: true }), ids
  )
  if (error) throw new Error(error.message)
  if (mensajes > 0) return true

  const { count: reservas, error: errorReservas } = await supabase
    .from('reservas')
    .select('id_reserva', { count: 'exact', head: true })
    .eq('id_propiedad', ids.idPropiedad)
    .eq('id_inquilino', ids.idInquilino)
  if (errorReservas) throw new Error(errorReservas.message)
  return reservas > 0
}

// Historial de una conversación de la que el usuario es parte. Cada mensaje lleva su id, así que no
// hace falta consultar la propiedad. Sin mensajes todavía (primer contacto) devuelve []
router.get('/:id_propiedad/:id_propietario/:id_inquilino', soloConPerfil, async (req, res) => {
  const ids = idsConversacion(req.params)
  if (!ids || !papelEnConversacion(req.perfiles, ids.idPropietario, ids.idInquilino)) {
    return res.status(404).json(NO_ENCONTRADA)
  }

  const { data, error } = await deLaConversacion(supabase.from('mensajes').select(COLUMNAS_CHAT), ids)
    .order('created_at', { ascending: true })

  if (error) return res.status(500).json({ error: error.message })
  res.json(data)
})

// POST / — el remitente sale del papel del usuario en la conversación; leido y la fecha los fija el
// servidor. El propietario solo escribe si ya hay relación (D1); el inquilino puede abrir una
// conversación sobre cualquier propiedad activa, y sobre una archivada solo si ya hay relación (D2)
router.post('/', soloConPerfil, async (req, res) => {
  const { id_propiedad, id_propietario, id_inquilino, contenido } = req.body
  if ([id_propiedad, id_propietario, id_inquilino, contenido].some(valor => valor === undefined || valor === null || valor === '')) {
    return res.status(400).json({ error: 'Faltan campos obligatorios' })
  }
  const ids = idsConversacion(req.body)
  if (!ids) return res.status(400).json(IDS_INVALIDOS)
  if (typeof contenido !== 'string') return res.status(400).json({ error: 'El mensaje debe ser texto' })
  const texto = contenido.trim()
  if (!texto) return res.status(400).json({ error: 'El mensaje no puede estar vacío' })
  if (texto.length > MAX_CONTENIDO) {
    return res.status(400).json({ error: `El mensaje no puede pasar de ${MAX_CONTENIDO} caracteres` })
  }

  try {
    const papel = papelEnConversacion(req.perfiles, ids.idPropietario, ids.idInquilino)
    if (!papel) return res.status(404).json(NO_ENCONTRADA)

    const { data: propiedad, error: errorPropiedad } = await supabase
      .from('propiedades')
      .select('id_propietario, archivada')
      .eq('id_propiedad', ids.idPropiedad)
      .maybeSingle()
    if (errorPropiedad) throw new Error(errorPropiedad.message)
    if (propiedad?.id_propietario !== ids.idPropietario) return res.status(404).json(NO_ENCONTRADA)

    const exigeRelacion = papel === 'propietario' || propiedad.archivada
    if (exigeRelacion && !(await hayRelacion(ids))) return res.status(404).json(NO_ENCONTRADA)

    const { data, error } = await supabase
      .from('mensajes')
      .insert([{
        id_propiedad: ids.idPropiedad,
        id_propietario: ids.idPropietario,
        id_inquilino: ids.idInquilino,
        remitente: papel,
        contenido: texto,
        leido: false
      }])
      .select(COLUMNAS_CHAT)
    if (error) return res.status(500).json({ error: error.message })
    res.status(201).json(data[0])
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// PUT /marcar-leido — marca solo lo que la otra parte envió al usuario en esa conversación
router.put('/marcar-leido', soloConPerfil, async (req, res) => {
  const ids = idsConversacion(req.body)
  if (!ids) return res.status(400).json(IDS_INVALIDOS)
  const papel = papelEnConversacion(req.perfiles, ids.idPropietario, ids.idInquilino)
  if (!papel) return res.status(404).json(NO_ENCONTRADA)

  const { error } = await deLaConversacion(supabase.from('mensajes').update({ leido: true }), ids)
    .eq('remitente', papel === 'inquilino' ? 'propietario' : 'inquilino')
    .eq('leido', false)

  if (error) return res.status(500).json({ error: error.message })
  res.json({ message: 'Mensajes marcados como leídos' })
})

export default router