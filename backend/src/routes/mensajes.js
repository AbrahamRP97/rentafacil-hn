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

// Historial de una conversación de la que el usuario es parte. Cada mensaje lleva su id, así que no
// hace falta consultar la propiedad. Sin mensajes todavía (primer contacto) devuelve []
router.get('/:id_propiedad/:id_propietario/:id_inquilino', soloConPerfil, async (req, res) => {
  const idPropiedad = idValido(req.params.id_propiedad)
  const idPropietario = idValido(req.params.id_propietario)
  const idInquilino = idValido(req.params.id_inquilino)
  if (!idPropiedad || !idPropietario || !idInquilino || !papelEnConversacion(req.perfiles, idPropietario, idInquilino)) {
    return res.status(404).json(NO_ENCONTRADA)
  }

  const { data, error } = await supabase
    .from('mensajes')
    .select('id_mensaje, remitente, contenido, leido, created_at')
    .eq('id_propiedad', idPropiedad)
    .eq('id_propietario', idPropietario)
    .eq('id_inquilino', idInquilino)
    .order('created_at', { ascending: true })

  if (error) return res.status(500).json({ error: error.message })
  res.json(data)
})

// Enviar un mensaje nuevo
router.post('/', async (req, res) => {
  const { id_propiedad, id_propietario, id_inquilino, remitente, contenido } = req.body

  if (!id_propiedad || !id_propietario || !id_inquilino || !remitente || !contenido) {
    return res.status(400).json({ error: 'Faltan campos obligatorios' })
  }

  const { data, error } = await supabase
    .from('mensajes')
    .insert([{ id_propiedad, id_propietario, id_inquilino, remitente, contenido, leido: false }])
    .select()

  if (error) return res.status(500).json({ error: error.message })
  res.status(201).json(data[0])
})

// Marcar como leídos los mensajes enviados por la otra parte
router.put('/marcar-leido', async (req, res) => {
  const { id_propiedad, id_propietario, id_inquilino, remitente_a_marcar } = req.body

  const { error } = await supabase
    .from('mensajes')
    .update({ leido: true })
    .eq('id_propiedad', id_propiedad)
    .eq('id_propietario', id_propietario)
    .eq('id_inquilino', id_inquilino)
    .eq('remitente', remitente_a_marcar)
    .eq('leido', false)

  if (error) return res.status(500).json({ error: error.message })
  res.json({ message: 'Mensajes marcados como leídos' })
})

export default router