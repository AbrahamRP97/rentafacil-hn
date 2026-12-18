import '@fontsource/poppins/latin-800.css'

// Tamaños en em: el logo escala con el font-size del contenedor (Navbar y responsive.css)
function LogoRenTuani() {
  return (
    <span style={styles.contenedor}>
      <svg viewBox="0 0 120 120" style={styles.icono} aria-hidden="true" focusable="false">
        <path
          d="M14 54 L40 32 L66 54 V82 H14 Z"
          style={styles.trazo}
          strokeWidth="9"
          strokeLinejoin="round"
        />
        <circle cx="40" cy="64" r="7" style={styles.relleno} />
        <path
          d="M66 66 H108 M94 66 V80 M106 66 V77"
          style={styles.trazo}
          strokeWidth="9"
          strokeLinecap="round"
        />
      </svg>
      <span style={styles.texto}>
        <span style={styles.ren}>Ren</span>
        <span style={styles.tuani}>Tuani</span>
      </span>
    </span>
  )
}

const styles = {
  contenedor: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '10px'
  },
  icono: {
    width: '1.6em',
    height: '1.6em',
    flexShrink: 0
  },
  trazo: {
    fill: 'none',
    stroke: 'var(--rt-amarillo)'
  },
  relleno: {
    fill: 'var(--rt-amarillo)'
  },
  texto: {
    fontFamily: "'Poppins', system-ui, sans-serif",
    fontWeight: 800,
    lineHeight: 1,
    whiteSpace: 'nowrap'
  },
  ren: {
    color: 'white'
  },
  tuani: {
    color: 'var(--rt-amarillo)'
  }
}

export default LogoRenTuani
