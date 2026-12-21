import axios from 'axios'
import { supabase } from './supabaseClient'

const api = axios.create({
  baseURL: 'https://rentafacil-hn-backend.onrender.com/api'
})

// Envía el token de la sesión solo a nuestro backend: el interceptor es de esta instancia, no del
// axios global, así que nunca viaja a otros dominios
api.interceptors.request.use(async (config) => {
  if (config.headers.has('Authorization')) return config
  try {
    const { data } = await supabase.auth.getSession()
    const token = data?.session?.access_token
    if (token) config.headers.set('Authorization', `Bearer ${token}`)
  } catch {
    // Si no se puede leer la sesión, la petición sale sin token, como hoy
  }
  return config
})

// Ids enteros de la base: cualquier otro valor sale como NaN y el servidor lo rechaza como hoy
const idEntero = (valor) => (/^\d+$/.test(String(valor)) ? Number(valor) : Number.NaN)

export const getPropiedades = () => api.get('/propiedades')
export const getPropiedad = (id) => api.get(`/propiedades/${idEntero(id)}`)
// Fechas ocupadas de una propiedad. Si no existe o está archivada (404), el calendario queda vacío
export const getOcupacion = (id) =>
  api.get(`/propiedades/${idEntero(id)}/ocupacion`).catch((err) => {
    if (err.response?.status === 404) return { data: [] }
    throw err
  })
export const createPropiedad = (data) => api.post('/propiedades', data)
export const updatePropiedad = (id, data) => api.put(`/propiedades/${encodeURIComponent(id)}`, data)
export const deletePropiedad = async (id) => {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  return api.delete(`/propiedades/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  })
}

export const createUbicacion = (data) => api.post('/ubicaciones', data)
export const updateUbicacion = (id, data) => api.put(`/ubicaciones/${encodeURIComponent(id)}`, data)
export const geocodificarDireccion = (data) => api.post('/ubicaciones/geocodificar', data)

export const getPropietario = (id) => api.get(`/propietarios/${idEntero(id)}`)
export const getInquilino = (id) => api.get(`/inquilinos/${idEntero(id)}`)

export const getReservas = () => api.get('/reservas')
export const createReserva = (data) => api.post('/reservas', data)
export const updateReserva = (id, data) => api.put(`/reservas/${encodeURIComponent(id)}`, data)

export const getContratos = () => api.get('/contratos')
export const getContrato = (id) => api.get(`/contratos/${idEntero(id)}`)
// Contrato con la propiedad y las dos partes, solo para ellas. rol dice cuál de las dos eres
export const getDocumentoContrato = (id) => api.get(`/contratos/${idEntero(id)}/documento`)
export const updateContrato = (id, data) => api.put(`/contratos/${idEntero(id)}`, data)

export const getPagos = async () => api.get('/pagos', { headers: await authHeaders() })
export const getImagenes = (id_propiedad) => api.get(`/imagenes/${encodeURIComponent(id_propiedad)}`)
export const deleteImagen = (id) => api.delete(`/imagenes/${encodeURIComponent(id)}`)
export const uploadImagen = (formData) =>
  api.post('/imagenes/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
export const setImagenPortada = (id_imagen) => api.put(`/imagenes/${encodeURIComponent(id_imagen)}/portada`)

export const createCalificacion = (data) => api.post('/calificaciones', data)

export const aprobarReserva = (data) => api.post('/transacciones/aprobar-reserva', data)
export const registrarPago = async (data) =>
  api.post('/transacciones/registrar-pago', data, { headers: await authHeaders() })
export const cancelarContrato = (data) => api.post('/transacciones/cancelar-contrato', data)
export const resolverPagoEfectivo = async (data) =>
  api.post('/transacciones/resolver-pago-efectivo', data, { headers: await authHeaders() })

// Chat interno
export const getConversacionesPropietario = (id_propietario) =>
  api.get(`/mensajes/conversaciones/propietario/${idEntero(id_propietario)}`)
export const getConversacionesInquilino = (id_inquilino) =>
  api.get(`/mensajes/conversaciones/inquilino/${idEntero(id_inquilino)}`)
export const getMensajesConversacion = (id_propiedad, id_propietario, id_inquilino) =>
  api.get(`/mensajes/${idEntero(id_propiedad)}/${idEntero(id_propietario)}/${idEntero(id_inquilino)}`)
export const enviarMensaje = (data) => api.post('/mensajes', data)
export const marcarMensajesLeidos = (data) => api.put('/mensajes/marcar-leido', data)

// Comprobante de transferencia
export const subirComprobante = (formData) =>
  api.post('/comprobantes/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })

// Pago con tarjeta (Stripe)
export const crearSesionPago = async (data) =>
  api.post('/pagos-stripe/crear-sesion', data, { headers: await authHeaders() })
export const verificarSesionPago = async (data) =>
  api.post('/pagos-stripe/verificar-sesion', data, { headers: await authHeaders() })

// Cotización de precios dinámicos
export const cotizarEstadia = (data) => api.post('/precios/cotizar', data)
export const simularPrecios = (data) => api.post('/precios/simular', data)


export default api

// Perfil del usuario (usa el token de sesión para identificar quién es)
const authHeaders = async () => {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  return token ? { Authorization: `Bearer ${token}` } : {}
}
export const getMiPerfil = async () => api.get('/perfil', { headers: await authHeaders() })
// Perfil propio solo si es del rol esperado ('anfitrion' o 'inquilino', los mismos valores que
// usuario.rol). Si no, null, como el 404 del antiguo /auth/:uid
export const getMiPerfilComo = async (rol) => {
  const { data } = await getMiPerfil()
  return data.rol === rol ? data.perfil : null
}
export const crearMiPerfil = async (datos) => api.post('/perfil', datos, { headers: await authHeaders() })
export const updateMiPerfil = async (datos) => api.put('/perfil', datos, { headers: await authHeaders() })
export const subirFotoPerfil = async (archivo) => {
  const formData = new FormData()
  formData.append('foto', archivo)
  return api.post('/perfil/foto', formData, { headers: await authHeaders() })
}
export const quitarFotoPerfil = async () => api.delete('/perfil/foto', { headers: await authHeaders() })
export const getConfigComisiones = () => api.get('/transacciones/config-comisiones')
export const adminResumen = async () => api.get('/admin/resumen', { headers: await authHeaders() })
export const adminLiquidar = async (id_propietario) =>
  api.post('/admin/liquidar', { id_propietario }, { headers: await authHeaders() })
export const adminActualizarConfig = async (datos) =>
  api.put('/admin/config', datos, { headers: await authHeaders() })

// Favoritos del inquilino
export const getFavoritos = async () => api.get('/favoritos', { headers: await authHeaders() })
export const agregarFavorito = async (id_propiedad) =>
  api.post('/favoritos', { id_propiedad }, { headers: await authHeaders() })
export const quitarFavorito = async (id_propiedad) =>
  api.delete(`/favoritos/${encodeURIComponent(id_propiedad)}`, { headers: await authHeaders() })