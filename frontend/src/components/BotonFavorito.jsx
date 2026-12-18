import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { agregarFavorito, quitarFavorito } from '../services/api'

function IconoCorazon({ relleno }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 21s-7.5-4.6-9.6-9.1C1 8.8 2.9 5 6.6 5c2.1 0 3.5 1.1 4.4 2.4h2C13.9 6.1 15.3 5 17.4 5 21.1 5 23 8.8 21.6 11.9 19.5 16.4 12 21 12 21z"
        style={{ fill: relleno ? 'var(--rt-rojo)' : 'none', stroke: 'var(--rt-rojo)' }}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// variante: 'tarjeta' (círculo sobre la imagen) o 'detalle' (botón con texto)
function BotonFavorito({ idPropiedad, esFavorito, onCambio, variante = 'tarjeta' }) {
  const { usuario } = useAuth()
  const [procesando, setProcesando] = useState(false)

  if (usuario?.rol !== 'inquilino') return null

  const handleClick = async (e) => {
    // La tarjeta puede estar dentro de un Link al detalle
    e.preventDefault()
    e.stopPropagation()
    if (procesando) return

    setProcesando(true)
    try {
      if (esFavorito) await quitarFavorito(idPropiedad)
      else await agregarFavorito(idPropiedad)
      onCambio?.(!esFavorito)
    } catch {
      // Si falla, el estado se queda como estaba
    } finally {
      setProcesando(false)
    }
  }

  const etiqueta = esFavorito ? 'Quitar de favoritos' : 'Guardar en favoritos'

  if (variante === 'detalle') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={procesando}
        aria-pressed={!!esFavorito}
        className="btn btn-suave btn-sm"
        style={styles.botonDetalle}
      >
        <IconoCorazon relleno={esFavorito} />
        {etiqueta}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={procesando}
      aria-pressed={!!esFavorito}
      aria-label={etiqueta}
      title={etiqueta}
      style={{ ...styles.botonTarjeta, opacity: procesando ? 0.6 : 1 }}
    >
      <IconoCorazon relleno={esFavorito} />
    </button>
  )
}

const styles = {
  botonTarjeta: {
    position: 'absolute',
    top: '0.6rem',
    right: '0.6rem',
    width: '38px',
    height: '38px',
    borderRadius: '50%',
    border: 'none',
    backgroundColor: 'rgba(255,255,255,0.92)',
    boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    padding: 0
  },
  botonDetalle: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem'
  },
}

export default BotonFavorito
