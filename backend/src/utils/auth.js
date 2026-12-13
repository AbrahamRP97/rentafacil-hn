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

export async function soloAdmin(req, res, next) {
  const user = await usuarioDelToken(req)
  if (!user) return res.status(401).json({ error: 'Inicia sesión como administrador' })
  if (user.app_metadata?.es_admin !== true) {
    return res.status(403).json({ error: 'Solo el administrador de la plataforma puede ver esto' })
  }
  req.admin = user
  next()
}