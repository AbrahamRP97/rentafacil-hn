import { describe, it, expect, vi, beforeEach } from 'vitest'
import axios from 'axios'

const { auth } = vi.hoisted(() => ({ auth: { getSession: vi.fn() } }))
vi.mock('../src/services/supabaseClient', () => ({ supabase: { auth } }))

const { default: api, getPropiedades, getMiPerfilComo } = await import('../src/services/api.js')

// Adaptador falso: guarda cada petición y responde sin salir a la red
let peticiones
let respuesta
const adaptador = async (config) => {
  peticiones.push(config)
  return { data: respuesta, status: 200, statusText: 'OK', headers: {}, config }
}
api.defaults.adapter = adaptador

const autorizacion = (config) => config.headers.get('Authorization')

beforeEach(() => {
  vi.resetAllMocks()
  peticiones = []
  respuesta = {}
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 'token-1' } } })
})

describe('token de la sesión en la instancia api', () => {
  it('lo envía cuando hay sesión', async () => {
    await getPropiedades()
    expect(autorizacion(peticiones[0])).toBe('Bearer token-1')
  })

  it('sin sesión la petición sale sin Authorization', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } })
    await getPropiedades()
    expect(autorizacion(peticiones[0])).toBeUndefined()
  })

  it('si no se puede leer la sesión, la petición sale igual, sin token', async () => {
    auth.getSession.mockRejectedValue(new Error('almacenamiento no disponible'))
    await getPropiedades()
    expect(peticiones).toHaveLength(1)
    expect(autorizacion(peticiones[0])).toBeUndefined()
  })

  it('no reemplaza una cabecera Authorization explícita', async () => {
    await api.get('/perfil', { headers: { Authorization: 'Bearer otro' } })
    expect(autorizacion(peticiones[0])).toBe('Bearer otro')
    expect(auth.getSession).not.toHaveBeenCalled()
  })

  it('apunta solo a nuestro backend', () => {
    expect(api.defaults.baseURL).toBe('https://rentafacil-hn-backend.onrender.com/api')
  })

  it('el axios global no envía el token a otros dominios', async () => {
    await axios.get('https://otro-dominio.ejemplo/recurso', { adapter: adaptador })
    expect(autorizacion(peticiones[0])).toBeUndefined()
    expect(auth.getSession).not.toHaveBeenCalled()
  })
})

describe('getMiPerfilComo', () => {
  it('anfitrión: devuelve su perfil y null si se pide como inquilino', async () => {
    respuesta = { rol: 'anfitrion', perfil: { id_propietario: 1, nombre: 'Luis', apellido: 'Paz' } }
    expect(await getMiPerfilComo('anfitrion')).toEqual(respuesta.perfil)
    expect(await getMiPerfilComo('inquilino')).toBeNull()
    expect(peticiones.every(p => p.url === '/perfil' && autorizacion(p) === 'Bearer token-1')).toBe(true)
  })

  it('inquilino: devuelve su perfil y null si se pide como anfitrión', async () => {
    respuesta = { rol: 'inquilino', perfil: { id_inquilino: 7 } }
    expect(await getMiPerfilComo('inquilino')).toEqual({ id_inquilino: 7 })
    expect(await getMiPerfilComo('anfitrion')).toBeNull()
  })
})
