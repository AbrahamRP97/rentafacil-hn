import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getFavoritos } from '../services/api'
import PropiedadCard from '../components/PropiedadCard'

function MisFavoritos() {
  const { usuario } = useAuth()
  const [favoritos, setFavoritos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!usuario) return
    let cancelado = false
    getFavoritos()
      .then(res => { if (!cancelado) setFavoritos(res.data) })
      .catch(() => { if (!cancelado) setError('No se pudieron cargar tus favoritos') })
      .finally(() => { if (!cancelado) setLoading(false) })
    return () => { cancelado = true }
  }, [usuario])

  const handleCambiarFavorito = (idPropiedad, esFavorito) => {
    if (!esFavorito) setFavoritos(prev => prev.filter(p => p.id_propiedad !== idPropiedad))
  }

  if (loading) return <p style={styles.mensaje}>Cargando tus favoritos...</p>

  return (
    <div style={styles.container}>
      <h2 style={styles.titulo}>Mis favoritos</h2>

      {error && <p style={styles.error}>{error}</p>}

      {!error && favoritos.length === 0 ? (
        <div style={styles.vacio}>
          <p style={styles.mensaje}>Aún no tienes propiedades favoritas.</p>
          <Link to="/propiedades" className="btn btn-primario">Explorar propiedades</Link>
        </div>
      ) : (
        <div style={styles.grid}>
          {favoritos.map(p => (
            <PropiedadCard
              key={p.id_propiedad}
              propiedad={p}
              esFavorito
              onCambiarFavorito={handleCambiarFavorito}
            />
          ))}
        </div>
      )}
    </div>
  )
}

const styles = {
  container: {
    padding: '2rem',
    fontFamily: 'sans-serif'
  },
  titulo: {
    fontSize: '1.8rem',
    color: 'var(--rt-tinta)',
    marginBottom: '1.5rem'
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    gap: '1.5rem'
  },
  vacio: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0.5rem'
  },
  error: {
    backgroundColor: '#ffe0e0',
    color: 'var(--rt-rojo)',
    padding: '0.8rem',
    borderRadius: '4px',
    textAlign: 'center',
    marginBottom: '1rem',
    fontSize: '0.9rem'
  },
  mensaje: {
    padding: '2rem',
    textAlign: 'center',
    color: '#888'
  }
}

export default MisFavoritos
