import { describe, it, expect } from 'vitest'
import { remitenteDe, mensajeErrorEnvio } from '../src/utils/mensajes.js'

const conEstado = (status, data) => ({ response: { status, data } })
const GENERICO_400 = 'No se pudo enviar el mensaje. Vuelve al centro de mensajes y abre la conversación de nuevo.'

describe('remitenteDe', () => {
  it('el anfitrión escribe como propietario', () => {
    expect(remitenteDe('anfitrion')).toBe('propietario')
  })

  it('el inquilino escribe como inquilino', () => {
    expect(remitenteDe('inquilino')).toBe('inquilino')
  })
})

describe('mensajeErrorEnvio', () => {
  it('400 sobre el texto escrito: el mensaje del servidor', () => {
    for (const texto of [
      'El mensaje no puede estar vacío',
      'El mensaje debe ser texto',
      'El mensaje no puede pasar de 4000 caracteres'
    ]) {
      expect(mensajeErrorEnvio(conEstado(400, { error: texto }))).toBe(texto)
    }
  })

  it('400 con otro mensaje: el texto general', () => {
    expect(mensajeErrorEnvio(conEstado(400, { error: 'Faltan campos obligatorios' }))).toBe(GENERICO_400)
    expect(mensajeErrorEnvio(conEstado(400, { error: 'Los datos de la conversación no son válidos' }))).toBe(GENERICO_400)
  })

  it('400 sin mensaje: el texto general', () => {
    expect(mensajeErrorEnvio(conEstado(400, {}))).toBe(GENERICO_400)
    expect(mensajeErrorEnvio(conEstado(400, undefined))).toBe(GENERICO_400)
  })

  it('401: la sesión expiró', () => {
    expect(mensajeErrorEnvio(conEstado(401, { error: 'Inicia sesión para continuar' })))
      .toBe('Tu sesión expiró. Vuelve a iniciar sesión.')
  })

  it('404: no puede escribir en esa conversación', () => {
    expect(mensajeErrorEnvio(conEstado(404, { error: 'Conversación no encontrada' })))
      .toBe('No puedes escribir en esta conversación.')
  })

  it('500: intentar de nuevo, sin mostrar el detalle del servidor', () => {
    expect(mensajeErrorEnvio(conEstado(500, { error: 'relation does not exist' })))
      .toBe('No se pudo enviar el mensaje. Intenta de nuevo.')
  })

  it('error de red, sin respuesta: intentar de nuevo', () => {
    expect(mensajeErrorEnvio(new Error('Network Error'))).toBe('No se pudo enviar el mensaje. Intenta de nuevo.')
  })
})
