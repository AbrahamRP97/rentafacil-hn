import supabase from '../db.js'

export async function usuarioDelToken(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (!token) return null

  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) return null
  return data.user
}

// Buscan el perfil ligado al usuario de Supabase Auth. Devuelven { data, error }
// tal cual para que cada ruta decida cómo manejar el error.
export function buscarPropietarioPorAuth(authUserId, columnas = '*') {
  return supabase
    .from('propietarios').select(columnas).eq('auth_user_id', authUserId).maybeSingle()
}

export function buscarInquilinoPorAuth(authUserId, columnas = '*') {
  return supabase
    .from('inquilinos').select(columnas).eq('auth_user_id', authUserId).maybeSingle()
}

// Devuelve el contrato solo si el usuario es su inquilino. Si es ajeno o no existe devuelve
// null en ambos casos, para no revelar qué contratos existen.
export async function buscarContratoDelInquilino(authUserId, idContrato) {
  const id = Number(idContrato)
  if (!Number.isInteger(id) || id <= 0) return null

  const { data, error } = await supabase
    .from('contratos')
    .select('id_contrato, estado, RESERVAS:reservas(INQUILINOS:inquilinos(auth_user_id))')
    .eq('id_contrato', id)
    .maybeSingle()
  if (error) throw new Error(error.message)

  const duenoContrato = data?.RESERVAS?.INQUILINOS?.auth_user_id
  return duenoContrato && duenoContrato === authUserId ? data : null
}

const ERROR_PERFIL = 'No se pudo comprobar tu perfil. Intenta de nuevo.'

async function perfilDe(buscar, authUserId, columna) {
  const { data, error } = await buscar(authUserId, columna)
  if (error) throw new Error(error.message)
  return data
}

// Crea un middleware que exige sesión y un perfil. cargar(req, authUserId) guarda el perfil en req
// y devuelve algo falso si no lo hay. Va antes de multer, así nadie más llega a subir un archivo
function exigirPerfil(sinSesion, sinPerfil, cargar) {
  return async (req, res, next) => {
    try {
      const user = await usuarioDelToken(req)
      if (!user) return res.status(401).json({ error: sinSesion })
      if (!(await cargar(req, user.id))) return res.status(403).json({ error: sinPerfil })
      req.usuario = user
      next()
    } catch {
      res.status(500).json({ error: ERROR_PERFIL })
    }
  }
}

export const soloPropietario = exigirPerfil('Inicia sesión como anfitrión', 'Solo los anfitriones pueden hacer esto', async (req, authUserId) => {
  req.propietario = await perfilDe(buscarPropietarioPorAuth, authUserId, 'id_propietario')
  return req.propietario
})

export const soloInquilino = exigirPerfil('Inicia sesión como inquilino', 'Solo los inquilinos pueden hacer esto', async (req, authUserId) => {
  req.inquilino = await perfilDe(buscarInquilinoPorAuth, authUserId, 'id_inquilino')
  return req.inquilino
})

// Para las rutas que usan las dos partes de un contrato: guarda req.perfiles con ambos (uno puede ser null)
export const soloConPerfil = exigirPerfil('Inicia sesión para continuar', 'Necesitas un perfil de inquilino o de anfitrión', async (req, authUserId) => {
  const [inquilino, propietario] = await Promise.all([
    perfilDe(buscarInquilinoPorAuth, authUserId, 'id_inquilino'),
    perfilDe(buscarPropietarioPorAuth, authUserId, 'id_propietario')
  ])
  req.perfiles = { inquilino, propietario }
  return inquilino || propietario
})

export const idValido = (valor) => {
  const id = Number(valor)
  return Number.isInteger(id) && id > 0 ? id : null
}

// El contrato y el papel del usuario en él ('inquilino' o 'propietario'), según los perfiles de
// soloConPerfil. Ajeno o inexistente: null en ambos casos
export async function buscarContratoDeLasPartes(perfiles, idContrato) {
  const id = idValido(idContrato)
  if (!id) return null
  const { data, error } = await supabase
    .from('contratos')
    .select('id_contrato, estado, RESERVAS:reservas(id_inquilino, PROPIEDADES:propiedades(id_propietario))')
    .eq('id_contrato', id)
    .maybeSingle()
  if (error) throw new Error(error.message)

  const reserva = data?.RESERVAS
  if (!reserva) return null
  if (perfiles.inquilino && reserva.id_inquilino === perfiles.inquilino.id_inquilino) {
    return { contrato: data, rol: 'inquilino' }
  }
  if (perfiles.propietario && reserva.PROPIEDADES?.id_propietario === perfiles.propietario.id_propietario) {
    return { contrato: data, rol: 'propietario' }
  }
  return null
}

// La propiedad solo si es de ese propietario. Ajena o inexistente: null en ambos casos
export async function buscarPropiedadDelPropietario(idPropietario, idPropiedad) {
  const id = idValido(idPropiedad)
  if (!id) return null
  const { data, error } = await supabase
    .from('propiedades')
    .select('id_propiedad, id_propietario, id_ubicacion')
    .eq('id_propiedad', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data && data.id_propietario === idPropietario ? data : null
}

// La reserva solo si es de una propiedad de ese propietario. Ajena o inexistente: null en ambos casos
export async function buscarReservaDelPropietario(idPropietario, idReserva) {
  const id = idValido(idReserva)
  if (!id) return null
  const { data, error } = await supabase
    .from('reservas')
    .select('id_reserva, id_propiedad, fecha_inicio, fecha_fin, estado')
    .eq('id_reserva', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return (await buscarPropiedadDelPropietario(idPropietario, data.id_propiedad)) ? data : null
}

// Las ubicaciones no tienen dueño: se puede usar una si existe y ninguna propiedad de otro
// propietario la usa (las archivadas cuentan). Para editarla (ligada: true) además debe usarla
// al menos una propiedad suya
export async function ubicacionUsablePor(idPropietario, idUbicacion, { ligada = false } = {}) {
  const id = idValido(idUbicacion)
  if (!id) return false
  const { data: ubicacion, error } = await supabase
    .from('ubicaciones').select('id_ubicacion').eq('id_ubicacion', id).maybeSingle()
  if (error) throw new Error(error.message)
  if (!ubicacion) return false

  const { data: usos, error: errorUsos } = await supabase
    .from('propiedades').select('id_propietario').eq('id_ubicacion', id)
  if (errorUsos) throw new Error(errorUsos.message)
  if (usos.some(p => p.id_propietario !== idPropietario)) return false
  return ligada ? usos.length > 0 : true
}

export async function soloAdmin(req, res, next) {
  const user = await usuarioDelToken(req)
  if (!user) return res.status(401).json({ error: 'Inicia sesión como administrador' })
  if (user.app_metadata?.es_admin !== true) {
    return res.status(403).json({ error: 'Solo el administrador de la plataforma puede ver esto' })
  }
  req.admin = user
  next()
}