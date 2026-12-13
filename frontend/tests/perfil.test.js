import { describe, it, expect, vi, beforeEach } from 'vitest'

const { http, auth } = vi.hoisted(() => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  auth: { getSession: vi.fn(), updateUser: vi.fn() }
}))
vi.mock('axios', () => ({ default: { create: () => http } }))
vi.mock('../src/services/supabaseClient', () => ({ supabase: { auth } }))

const { asegurarPerfil } = await import('../src/services/perfil.js')

const fallo = (status, error) => Object.assign(new Error('http'), { response: { status, data: { error } } })
const usuario = (metadatos = {}) => ({
  id: 'auth-1',
  email: 'ana@prueba.hn',
  user_metadata: {
    nombre: 'Ana', apellido: 'López', telefono: '9999-9999', rol: 'inquilino',
    dni: '0801-1990-12345', perfil_pendiente: true, ...metadatos
  }
})
const datos = { nombre: 'Ana', apellido: 'López', telefono: '9999-9999', dni: '0801-1990-12345' }
const conToken = { headers: { Authorization: 'Bearer token-1' } }

beforeEach(() => {
  vi.resetAllMocks()
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 'token-1' } } })
  auth.updateUser.mockResolvedValue({ data: { user: { id: 'auth-1', user_metadata: {} } }, error: null })
})

describe('asegurarPerfil', () => {
  it('no hace nada sin sesión ni en cuentas que ya tienen perfil', async () => {
    expect((await asegurarPerfil(undefined)).error).toBeNull()
    expect((await asegurarPerfil(usuario({ perfil_pendiente: undefined }))).error).toBeNull()
    expect(http.post).not.toHaveBeenCalled()
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it('crea el perfil con el token, sin enviar auth_user_id, correo ni rol', async () => {
    http.post.mockResolvedValue({ data: {} })
    expect((await asegurarPerfil(usuario())).error).toBeNull()
    expect(http.post.mock.calls).toEqual([['/perfil', datos, conToken]])
  })

  it('al terminar borra el DNI y la marca de pendiente', async () => {
    http.post.mockResolvedValue({ data: {} })
    await asegurarPerfil(usuario())
    expect(auth.updateUser).toHaveBeenCalledWith({
      data: { telefono: '9999-9999', dni: null, perfil_pendiente: null }
    })
  })

  it('si falla conserva los metadatos y muestra el motivo', async () => {
    http.post.mockRejectedValue(fallo(409, 'Ese DNI ya está registrado'))
    expect((await asegurarPerfil(usuario())).error).toBe('Ese DNI ya está registrado')
    http.post.mockRejectedValue(new Error('sin red'))
    expect((await asegurarPerfil(usuario())).error).toMatch(/conectar/)
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it('usa el DNI corregido en lugar del registrado', async () => {
    http.post.mockResolvedValue({ data: {} })
    await asegurarPerfil(usuario(), { dni: '0801-1990-00000' })
    expect(http.post.mock.calls[0][1].dni).toBe('0801-1990-00000')
  })

  it('dos llamadas simultáneas crean un solo perfil', async () => {
    http.post.mockResolvedValue({ data: {} })
    await Promise.all([asegurarPerfil(usuario()), asegurarPerfil(usuario())])
    expect(http.post).toHaveBeenCalledTimes(1)
  })

  it('avisa si el perfil se creó pero no se pudieron limpiar los metadatos', async () => {
    http.post.mockResolvedValue({ data: {} })
    auth.updateUser.mockResolvedValue({ data: {}, error: { message: 'falló' } })
    expect((await asegurarPerfil(usuario())).error).toMatch(/último paso/)
  })
})

describe('respaldo con el backend anterior', () => {
  it.each([['inquilino', '/inquilinos'], ['anfitrion', '/propietarios']])(
    'crea el perfil de %s en %s', async (rol, ruta) => {
      http.post.mockRejectedValueOnce(fallo(404)).mockResolvedValueOnce({ data: {} })
      http.get.mockRejectedValue(fallo(404, 'No se encontró tu perfil'))
      expect((await asegurarPerfil(usuario({ rol }))).error).toBeNull()
      expect(http.post.mock.calls[1]).toEqual([
        ruta, { ...datos, email: 'ana@prueba.hn', auth_user_id: 'auth-1' }
      ])
      expect(auth.updateUser).toHaveBeenCalledTimes(1)
    })

  it('no lo vuelve a crear si ya existe', async () => {
    http.post.mockRejectedValueOnce(fallo(404))
    http.get.mockResolvedValue({ data: { rol: 'inquilino' } })
    expect((await asegurarPerfil(usuario())).error).toBeNull()
    expect(http.post).toHaveBeenCalledTimes(1)
  })

  it('no usa el respaldo con errores distintos de 404', async () => {
    http.post.mockRejectedValue(fallo(500, 'error interno'))
    expect((await asegurarPerfil(usuario())).error).toMatch(/Intenta de nuevo/)
    expect(http.post).toHaveBeenCalledTimes(1)
  })

  it('traduce el DNI repetido que devuelve la base', async () => {
    http.post.mockRejectedValueOnce(fallo(404))
      .mockRejectedValueOnce(fallo(500, 'duplicate key value violates unique constraint "uk_inquilino_dni"'))
    http.get.mockRejectedValue(fallo(404))
    expect((await asegurarPerfil(usuario())).error).toBe('Ese DNI ya está registrado en otra cuenta.')
  })
})
