import { describe, it, expect, vi, afterEach } from 'vitest'
import { marcarSesionCookie, borrarSesionCookie } from '../src/utils/sesionCookie'

describe('sesionCookie', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('marca la sesión con rf_sesion=1 por 30 días', () => {
    const doc = { cookie: '' }
    vi.stubGlobal('document', doc)
    marcarSesionCookie()
    expect(doc.cookie).toBe('rf_sesion=1; Path=/; SameSite=Lax; Secure; Max-Age=2592000')
  })

  it('borra la cookie con valor vacío y Max-Age=0', () => {
    const doc = { cookie: '' }
    vi.stubGlobal('document', doc)
    borrarSesionCookie()
    expect(doc.cookie).toBe('rf_sesion=; Path=/; SameSite=Lax; Secure; Max-Age=0')
  })

  it('solo guarda el indicador, sin datos del usuario', () => {
    const doc = { cookie: '' }
    vi.stubGlobal('document', doc)
    marcarSesionCookie()
    expect(doc.cookie.split(';')[0]).toBe('rf_sesion=1')
  })
})