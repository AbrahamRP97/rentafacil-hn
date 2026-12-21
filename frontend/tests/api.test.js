import { describe, it, expect, vi, beforeEach } from 'vitest'
import axios, { AxiosError } from 'axios'

const { auth } = vi.hoisted(() => ({ auth: { getSession: vi.fn() } }))
vi.mock('../src/services/supabaseClient', () => ({ supabase: { auth } }))

const { default: api, getPropiedades, getMiPerfilComo, getOcupacion, getDocumentoContrato } =
  await import('../src/services/api.js')

// Adaptador falso: guarda cada petición y responde sin salir a la red. Con estado 400 o más
// rechaza como lo hace axios con una respuesta de error
let peticiones
let respuesta
let estado
const adaptador = async (config) => {
  peticiones.push(config)
  const res = { data: respuesta, status: estado, statusText: '', headers: {}, config }
  if (estado >= 400) throw new AxiosError(`Error ${estado}`, AxiosError.ERR_BAD_RESPONSE, config, null, res)
  return res
}
api.defaults.adapter = adaptador

const autorizacion = (config) => config.headers.get('Authorization')

beforeEach(() => {
  vi.resetAllMocks()
  peticiones = []
  respuesta = {}
  estado = 200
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

describe('getOcupacion', () => {
  it('pide la ocupación de la propiedad y devuelve la lista', async () => {
    respuesta = [{ fecha_inicio: '2027-01-01', fecha_fin: '2027-01-10', estado: 'aprobada' }]
    const res = await getOcupacion('10')
    expect(peticiones[0].url).toBe('/propiedades/10/ocupacion')
    expect(peticiones[0].method).toBe('get')
    expect(res.data).toEqual(respuesta)
  })

  it('un 404 (inexistente o archivada) devuelve el calendario vacío', async () => {
    estado = 404
    respuesta = { error: 'Propiedad no encontrada' }
    expect(await getOcupacion(999)).toEqual({ data: [] })
  })

  it('un 500 sigue siendo un error', async () => {
    estado = 500
    respuesta = { error: 'fallo' }
    await expect(getOcupacion(10)).rejects.toMatchObject({ response: { status: 500 } })
  })

  it('un error de red sigue siendo un error', async () => {
    api.defaults.adapter = async (config) => {
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
    }
    try {
      await expect(getOcupacion(10)).rejects.toMatchObject({ code: AxiosError.ERR_NETWORK })
    } finally {
      api.defaults.adapter = adaptador
    }
  })

  it('un id que no es entero sale como NaN, igual que getPropiedad', async () => {
    await getOcupacion('abc')
    expect(peticiones[0].url).toBe('/propiedades/NaN/ocupacion')
  })
})

describe('getDocumentoContrato', () => {
  it('pide el documento del contrato con el token de la sesión', async () => {
    respuesta = { rol: 'inquilino', contrato: { id_contrato: 5 } }
    const res = await getDocumentoContrato('5')
    expect(peticiones[0].url).toBe('/contratos/5/documento')
    expect(peticiones[0].method).toBe('get')
    expect(autorizacion(peticiones[0])).toBe('Bearer token-1')
    expect(res.data).toEqual(respuesta)
  })

  it('un 404 (contrato ajeno o inexistente) es un error, sin respaldo', async () => {
    estado = 404
    respuesta = { error: 'Contrato no encontrado' }
    await expect(getDocumentoContrato(5)).rejects.toMatchObject({ response: { status: 404 } })
  })

  it('un id que no es entero sale como NaN', async () => {
    await getDocumentoContrato('5/../../pagos')
    expect(peticiones[0].url).toBe('/contratos/NaN/documento')
  })
})
