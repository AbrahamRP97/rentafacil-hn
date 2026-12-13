import { supabase } from './supabaseClient'
import { crearMiPerfil } from './api'

function mensajeError(err) {
  const estado = err.response?.status
  const detalle = String(err.response?.data?.error || '')

  if (!estado) return 'No se pudo conectar con el servidor. Intenta de nuevo.'
  if (estado === 401) return 'Tu sesión venció. Vuelve a iniciar sesión.'
  // El backend anterior devuelve el error de la base tal cual
  if (/uk_(inquilino|propietario)_dni/.test(detalle)) return 'Ese DNI ya está registrado en otra cuenta.'
  if (estado < 500 && detalle) return detalle
  return 'No se pudo crear tu perfil. Intenta de nuevo.'
}

async function completarPerfil(usuarioAuth, correcciones) {
  const { nombre, apellido, telefono, dni } = { ...usuarioAuth.user_metadata, ...correcciones }

  try {
    await crearMiPerfil({ nombre, apellido, telefono, dni }, usuarioAuth)
  } catch (err) {
    return { error: mensajeError(err) }
  }

  // Los metadatos viajan dentro del token: el DNI solo se guarda ahí hasta crear el perfil
  const { data, error } = await supabase.auth.updateUser({
    data: { telefono, dni: null, perfil_pendiente: null }
  })
  if (error) return { error: 'Tu perfil se creó, pero faltó un último paso. Intenta de nuevo.' }
  return { error: null, user: data.user }
}

let enCurso = null

// Crea el perfil de inquilino o propietario en la primera sesión de la cuenta.
// No llamar dentro de onAuthStateChange: usar el cliente de Supabase ahí puede bloquearlo.
export function asegurarPerfil(usuarioAuth, correcciones = {}) {
  if (usuarioAuth?.user_metadata?.perfil_pendiente !== true) {
    return Promise.resolve({ error: null, user: usuarioAuth })
  }
  enCurso ||= completarPerfil(usuarioAuth, correcciones).finally(() => { enCurso = null })
  return enCurso
}
