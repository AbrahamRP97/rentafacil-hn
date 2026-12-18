import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

function FormularioPerfil() {
  const { usuario, completarPerfil, errorPerfil } = useAuth()
  const [form, setForm] = useState({ dni: usuario.dni_pendiente, telefono: usuario.telefono })
  const [errorForm, setErrorForm] = useState(null)
  const [guardando, setGuardando] = useState(false)

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorForm(null)

    if (!form.dni.trim()) {
      setErrorForm('Escribe tu DNI')
      return
    }

    setGuardando(true)
    await completarPerfil({ dni: form.dni.trim(), telefono: form.telefono.trim() })
    setGuardando(false)
  }

  const error = errorForm || errorPerfil

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={styles.titulo}>Completa tu perfil</h2>
        <p style={styles.subtitulo}>Tu cuenta ya existe. Revisa estos datos para terminar.</p>

        {error && <p style={styles.error}>{error}</p>}

        <form style={styles.form} onSubmit={handleSubmit}>
          <div style={styles.campo}>
            <label htmlFor="dni" style={styles.label}>DNI *</label>
            <input
              id="dni"
              type="text"
              name="dni"
              maxLength={20}
              value={form.dni}
              onChange={handleChange}
              placeholder="0801-1990-12345"
              style={styles.input}
            />
          </div>

          <div style={styles.campo}>
            <label htmlFor="telefono" style={styles.label}>Teléfono</label>
            <input
              id="telefono"
              type="text"
              name="telefono"
              maxLength={20}
              value={form.telefono}
              onChange={handleChange}
              placeholder="9999-9999"
              style={styles.input}
            />
          </div>

          <button type="submit" className="btn btn-primario btn-block" disabled={guardando}>
            {guardando ? 'Guardando...' : 'Guardar y continuar'}
          </button>
        </form>
      </div>
    </div>
  )
}

function CompletarPerfil() {
  const { usuario, cargandoSesion } = useAuth()

  if (cargandoSesion) return <p style={styles.mensaje}>Cargando...</p>
  if (!usuario) return <Navigate to="/login" />
  if (!usuario.perfil_pendiente) return <Navigate to="/" />

  return <FormularioPerfil />
}

const styles = {
  mensaje: { padding: '2rem', textAlign: 'center', color: '#888' },
  container: {
    minHeight: '80vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f5f5f5',
    fontFamily: 'sans-serif',
    padding: '2rem'
  },
  card: {
    backgroundColor: 'white',
    borderRadius: '8px',
    padding: '2.5rem',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
    width: '100%',
    maxWidth: '400px'
  },
  titulo: { fontSize: '1.8rem', color: 'var(--rt-tinta)', marginBottom: '0.3rem', textAlign: 'center' },
  subtitulo: { color: '#888', textAlign: 'center', marginBottom: '2rem' },
  error: {
    backgroundColor: '#ffe0e0',
    color: 'var(--rt-rojo)',
    padding: '0.8rem',
    borderRadius: '4px',
    textAlign: 'center',
    marginBottom: '1rem',
    fontSize: '0.9rem'
  },
  form: { display: 'flex', flexDirection: 'column', gap: '1.2rem' },
  campo: { display: 'flex', flexDirection: 'column', gap: '0.4rem' },
  label: { fontSize: '0.9rem', color: '#555', fontWeight: 'bold' },
  input: {
    padding: '0.7rem 1rem',
    borderRadius: '4px',
    border: '1px solid #ddd',
    fontSize: '1rem',
    outline: 'none'
  }
}

export default CompletarPerfil
