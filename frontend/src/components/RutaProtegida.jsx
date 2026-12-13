import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

function RutaProtegida({ children, rol }) {
  const { usuario, cargandoSesion } = useAuth()

  // Espera a que Supabase restaure la sesión antes de decidir si redirigir
  if (cargandoSesion) {
    return <p style={styles.mensaje}>Cargando...</p>
  }

  if (!usuario) {
    return <Navigate to="/login" />
  }

  if (usuario.perfil_pendiente) {
    return <Navigate to="/completar-perfil" />
  }

  if (rol && usuario.rol !== rol) {
    return <Navigate to="/" />
  }

  return children
}

const styles = {
  mensaje: {
    padding: '2rem',
    textAlign: 'center',
    color: '#888'
  }
}

export default RutaProtegida
