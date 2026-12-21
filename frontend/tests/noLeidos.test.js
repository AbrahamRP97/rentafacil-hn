import { describe, it, expect, vi, beforeEach } from 'vitest'

const { http, auth } = vi.hoisted(() => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), interceptors: { request: { use: vi.fn() } } },
  auth: { getSession: vi.fn() }
}))
vi.mock('axios', () => ({ default: { create: () => http } }))
vi.mock('../src/services/supabaseClient', () => ({ supabase: { auth } }))

const { crearContadorNoLeidos } = await import('../src/services/noLeidos.js')

const fallo = (status) => Object.assign(new Error('http'), { response: { status, data: { error: 'x' } } })
const errorDeRed = () => new Error('Network Error')

const PERFIL_ANFITRION = { rol: 'anfitrion', perfil: { id_propietario: 7 } }
const PERFIL_INQUILINO = { rol: 'inquilino', perfil: { id_inquilino: 3 } }
const conversaciones = (...noLeidos) => noLeidos.map(n => ({ no_leidos: n }))

// Responde a cada URL con lo que diga el mapa; una función se llama en cada petición
let respuestas
const pedidas = (url) => http.get.mock.calls.filter(([u]) => u === url).length

beforeEach(() => {
  vi.resetAllMocks()
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 'token-1' } } })
  respuestas = {}
  http.get.mockImplementation(async (url) => {
    const respuesta = respuestas[url]
    if (respuesta === undefined) throw new Error(`URL inesperada: ${url}`)
    return { data: typeof respuesta === 'function' ? respuesta() : respuesta }
  })
})

describe('crearContadorNoLeidos', () => {
  it('pide el perfil una sola vez en tres vueltas y la lista en cada una', async () => {
    respuestas['/perfil'] = PERFIL_ANFITRION
    respuestas['/mensajes/conversaciones/propietario/7'] = conversaciones(1, 2)
    const actualizar = crearContadorNoLeidos('anfitrion')

    for (let i = 0; i < 3; i++) expect(await actualizar()).toBe(3)
    expect(pedidas('/perfil')).toBe(1)
    expect(pedidas('/mensajes/conversaciones/propietario/7')).toBe(3)
  })

  it('suma los no leídos del inquilino', async () => {
    respuestas['/perfil'] = PERFIL_INQUILINO
    respuestas['/mensajes/conversaciones/inquilino/3'] = conversaciones(0, 4, 1)
    expect(await crearContadorNoLeidos('inquilino')()).toBe(5)
  })

  it('una lista vacía suma 0', async () => {
    respuestas['/perfil'] = PERFIL_ANFITRION
    respuestas['/mensajes/conversaciones/propietario/7'] = []
    expect(await crearContadorNoLeidos('anfitrion')()).toBe(0)
  })

  it('un 404 de /perfil es «sin perfil» y no vuelve a pedir nada', async () => {
    respuestas['/perfil'] = () => { throw fallo(404) }
    const actualizar = crearContadorNoLeidos('inquilino')

    expect(await actualizar()).toBeNull()
    expect(await actualizar()).toBeNull()
    expect(http.get).toHaveBeenCalledTimes(1)
  })

  it('un perfil de otro rol es «sin perfil» y no vuelve a pedir nada', async () => {
    respuestas['/perfil'] = PERFIL_INQUILINO
    const actualizar = crearContadorNoLeidos('anfitrion')

    expect(await actualizar()).toBeNull()
    expect(await actualizar()).toBeNull()
    expect(http.get).toHaveBeenCalledTimes(1)
  })

  for (const [caso, error] of [['un 401', () => fallo(401)], ['un 500', () => fallo(500)], ['un error de red', errorDeRed]]) {
    it(`${caso} de /perfil se lanza y la vuelta siguiente pide el perfil otra vez`, async () => {
      let primera = true
      respuestas['/perfil'] = () => {
        if (primera) { primera = false; throw error() }
        return PERFIL_INQUILINO
      }
      respuestas['/mensajes/conversaciones/inquilino/3'] = conversaciones(2)
      const actualizar = crearContadorNoLeidos('inquilino')

      await expect(actualizar()).rejects.toThrow()
      expect(await actualizar()).toBe(2)
      expect(pedidas('/perfil')).toBe(2)
    })
  }

  it('un fallo de la lista se lanza sin olvidar el perfil', async () => {
    let primera = true
    respuestas['/perfil'] = PERFIL_ANFITRION
    respuestas['/mensajes/conversaciones/propietario/7'] = () => {
      if (primera) { primera = false; throw fallo(500) }
      return conversaciones(1)
    }
    const actualizar = crearContadorNoLeidos('anfitrion')

    await expect(actualizar()).rejects.toThrow()
    expect(await actualizar()).toBe(1)
    expect(pedidas('/perfil')).toBe(1)
  })
})
