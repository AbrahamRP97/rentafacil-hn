import { createContext, useContext, useState, useEffect } from 'react'
import { supabase } from '../services/supabaseClient'
import { asegurarPerfil } from '../services/perfil'
import { marcarSesionCookie, borrarSesionCookie } from '../utils/sesionCookie'

const AuthContext = createContext()

function sincronizarCookie(session) {
  if (session) marcarSesionCookie()
  else borrarSesionCookie()
}

// Convierte el usuario de Supabase Auth al formato que ya usa el resto de la app
function mapUsuario(supabaseUser) {
  if (!supabaseUser) return null
  return {
    id: supabaseUser.id,
    email: supabaseUser.email,
    nombre: supabaseUser.user_metadata?.nombre || '',
    apellido: supabaseUser.user_metadata?.apellido || '',
    telefono: supabaseUser.user_metadata?.telefono || '',
    foto_url: supabaseUser.user_metadata?.foto_url || '',
    rol: supabaseUser.user_metadata?.rol || 'inquilino',
    es_admin: supabaseUser.app_metadata?.es_admin === true,
    perfil_pendiente: supabaseUser.user_metadata?.perfil_pendiente === true,
    dni_pendiente: supabaseUser.user_metadata?.dni || ''
  }
}

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null)
  const [cargandoSesion, setCargandoSesion] = useState(true)
  const [errorPerfil, setErrorPerfil] = useState(null)

  // Crea el perfil si la cuenta aún no lo tiene. Devuelve true cuando ya está listo
  const prepararPerfil = async (usuarioAuth, correcciones) => {
    const { error, user } = await asegurarPerfil(usuarioAuth, correcciones)
    setErrorPerfil(error)
    setUsuario(mapUsuario(error ? usuarioAuth : user))
    return !error
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      sincronizarCookie(data.session)
      await prepararPerfil(data.session?.user)
      setCargandoSesion(false)
    })

    // Escucha cambios de sesión (login, logout, refresh de token) en tiempo real
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      sincronizarCookie(session)
      setUsuario(mapUsuario(session?.user))
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { error: error.message }
    return { error: null, perfilListo: await prepararPerfil(data.user) }
  }

  const registrar = async ({ email, password, nombre, apellido, telefono, rol, dni }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { nombre, apellido, telefono, rol, dni, perfil_pendiente: true }
      }
    })
    if (error) return { error: error.message }
    // Con la confirmación de correo activa no hay sesión: el perfil se crea al entrar por primera vez
    if (!data.session) return { error: null, haySesion: false }
    return { error: null, haySesion: true, perfilListo: await prepararPerfil(data.user) }
  }

  const completarPerfil = async (correcciones) => {
    const { data } = await supabase.auth.getSession()
    return prepararPerfil(data.session?.user, correcciones)
  }

  const logout = async () => {
    await supabase.auth.signOut()
    borrarSesionCookie()
    setUsuario(null)
    setErrorPerfil(null)
  }

  return (
    <AuthContext.Provider value={{ usuario, login, registrar, logout, cargandoSesion, completarPerfil, errorPerfil }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}