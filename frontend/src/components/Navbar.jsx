import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { crearContadorNoLeidos } from '../services/noLeidos'
import LogoRenTuani from './LogoRenTuani'

const INTERVALO_ACTUALIZACION = 15000 // 15 segundos

function Navbar() {
  const { usuario, logout } = useAuth()
  const navigate = useNavigate()
  // Se guarda de quién es la cuenta: tras cerrar sesión o cambiar de cuenta se muestra 0 sin tocar el estado
  const [contador, setContador] = useState({ id: null, total: 0 })
  const noLeidos = usuario && contador.id === usuario.id ? contador.total : 0

  useEffect(() => {
    if (!usuario) return

    let cancelado = false
    const actualizar = crearContadorNoLeidos(usuario.rol)

    const vuelta = async () => {
      try {
        const total = await actualizar()
        if (cancelado) return
        // Sin perfil de ese rol no hay nada que contar: se deja de preguntar hasta que cambie el usuario
        if (total === null) clearInterval(intervalo)
        setContador({ id: usuario.id, total: total ?? 0 })
      } catch {
        // 401, 5xx o red: se conserva el contador y se reintenta en la vuelta siguiente
      }
    }

    const intervalo = setInterval(vuelta, INTERVALO_ACTUALIZACION)
    void vuelta()
    return () => { cancelado = true; clearInterval(intervalo) }
  }, [usuario])

  const handleLogout = async () => {
    await logout()
    navigate('/')
  }

  const iniciales = usuario
    ? `${(usuario.nombre || usuario.email || '?')[0]}${(usuario.apellido || '')[0] || ''}`.toUpperCase()
    : ''
  const avatar = usuario?.foto_url
    ? <img src={usuario.foto_url} alt="Foto de perfil" style={styles.avatar} />
    : <span style={styles.avatarIniciales}>{iniciales}</span>

  return (
    <nav className="navbar" style={styles.nav}>
      <Link to="/" className="navbar-logo" style={styles.logo} aria-label="RenTuani, inicio">
        <LogoRenTuani />
      </Link>
      <div className="navbar-links" style={styles.links}>
        <Link to="/" style={styles.link}>Inicio</Link>
        <Link to="/propiedades" style={styles.link}>Propiedades</Link>

        {usuario && (
          <Link to="/mensajes" style={styles.linkMensajes}>
            Mensajes
            {noLeidos > 0 && <span style={styles.badge}>{noLeidos}</span>}
          </Link>
        )}

        {usuario?.es_admin && (
          <Link to="/admin-plataforma" className="btn btn-claro btn-sm">Admin plataforma</Link>
        )}

        {!usuario && (
          <>
            <Link to="/login" style={styles.link}>Iniciar Sesión</Link>
            <Link to="/admin" className="btn btn-primario btn-sm">Anfitriones</Link>
          </>
        )}

        {usuario && usuario.rol === 'anfitrion' && (
          <>
            <Link to="/admin" className="btn btn-primario btn-sm">Panel Admin</Link>
            <Link to="/perfil" style={styles.linkPerfil} title="Mi perfil">
              {avatar}
              <span>Mi perfil</span>
            </Link>
            <button onClick={handleLogout} className="btn btn-claro btn-sm">Cerrar Sesión</button>
          </>
        )}

        {usuario && usuario.rol === 'inquilino' && (
          <>
            <Link to="/mis-reservas" style={styles.link}>Mis reservas</Link>
            <Link to="/mis-favoritos" style={styles.link}>Mis favoritos</Link>
            <Link to="/perfil" style={styles.linkPerfil} title="Mi perfil">
              {avatar}
              <span>Mi perfil</span>
            </Link>
            <button onClick={handleLogout} className="btn btn-claro btn-sm">Cerrar Sesión</button>
          </>
        )}
      </div>
    </nav>
  )
}

const styles = {
  nav: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '1rem 2rem',
    backgroundColor: 'var(--rt-tinta)',
    color: 'white'
  },
  logo: {
    color: 'white',
    textDecoration: 'none',
    fontSize: '26px'
  },
  links: {
    display: 'flex',
    gap: '1.5rem',
    alignItems: 'center'
  },
  link: {
    color: 'white',
    textDecoration: 'none',
    fontSize: '1rem'
  },
  linkMensajes: {
    color: 'white',
    textDecoration: 'none',
    fontSize: '1rem',
    display: 'flex',
    alignItems: 'center',
    gap: '0.4rem'
  },
  linkPerfil: {
    color: 'white',
    textDecoration: 'none',
    fontSize: '1rem',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem'
  },
  avatar: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    objectFit: 'cover',
    border: '2px solid white'
  },
  avatarIniciales: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    backgroundColor: 'var(--rt-amarillo)',
    color: 'var(--rt-tinta)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '0.8rem',
    fontWeight: 'bold',
    border: '2px solid white'
  },
  badge: {
    backgroundColor: 'var(--rt-amarillo)',
    color: 'var(--rt-tinta)',
    borderRadius: '50%',
    minWidth: '20px',
    height: '20px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '0.7rem',
    fontWeight: 'bold',
    padding: '0 0.3rem'
  },
}

export default Navbar