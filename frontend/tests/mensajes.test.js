import { describe, it, expect } from 'vitest'
import { remitenteDe, mensajeErrorEnvio, nombreOtraParte, nombreDesdePropiedad } from '../src/utils/mensajes.js'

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

describe('nombreOtraParte', () => {
  // Lista del anfitrión: cada conversación trae al inquilino
  const delAnfitrion = [
    { id_propiedad: 10, id_propietario: 1, id_inquilino: 5, inquilino: { nombre: 'Ana', apellido: 'López' } },
    { id_propiedad: 20, id_propietario: 1, id_inquilino: 6, inquilino: { nombre: 'Beto', apellido: 'Paz' } }
  ]
  // Lista del inquilino: cada conversación trae al propietario
  const delInquilino = [
    { id_propiedad: 10, id_propietario: 1, id_inquilino: 5, propietario: { nombre: 'Dora', apellido: 'Reyes' } },
    { id_propiedad: 30, id_propietario: 6, id_inquilino: 5, propietario: { nombre: 'Omar', apellido: 'Cruz' } }
  ]

  it('anfitrión: el inquilino de esa conversación', () => {
    expect(nombreOtraParte(delAnfitrion, '10', '5', 'anfitrion')).toBe('Ana López')
  })

  it('inquilino: el propietario de esa conversación', () => {
    expect(nombreOtraParte(delInquilino, '30', '6', 'inquilino')).toBe('Omar Cruz')
  })

  it('la misma persona en otra propiedad no cuenta', () => {
    expect(nombreOtraParte(delAnfitrion, '20', '5', 'anfitrion')).toBeNull()
  })

  it('el mismo id en el otro rol no se confunde', () => {
    // En la propiedad 30, el 6 es el propietario; para un anfitrión se busca un inquilino 6 en la 30, que no existe
    expect(nombreOtraParte(delInquilino, '30', '6', 'anfitrion')).toBeNull()
    // En la propiedad 20, el 6 es el inquilino; como inquilino se busca un propietario 6 en la 20
    expect(nombreOtraParte(delAnfitrion, '20', '6', 'inquilino')).toBeNull()
  })

  it('una lista vacía devuelve null', () => {
    expect(nombreOtraParte([], '10', '5', 'inquilino')).toBeNull()
  })

  it('una lista que no es un arreglo devuelve null sin lanzar', () => {
    for (const lista of [undefined, null, {}, 'error', { data: [] }]) {
      expect(nombreOtraParte(lista, '10', '5', 'anfitrion')).toBeNull()
    }
  })

  it('acepta los ids de la URL como texto o como número', () => {
    expect(nombreOtraParte(delAnfitrion, '10', '5', 'anfitrion')).toBe('Ana López')
    expect(nombreOtraParte(delAnfitrion, 10, 5, 'anfitrion')).toBe('Ana López')
  })

  it('anfitrión sin conversación con ese inquilino: null, y la pantalla muestra «Usuario»', () => {
    expect(nombreOtraParte(delAnfitrion, '10', '99', 'anfitrion')).toBeNull()
  })
})

describe('nombreDesdePropiedad', () => {
  const propiedad = { id_propiedad: 10, id_propietario: 1, PROPIETARIOS: { nombre: 'Dora', apellido: 'Reyes' } }

  it('el dueño correcto: su nombre y apellido', () => {
    expect(nombreDesdePropiedad(propiedad, '1')).toBe('Dora Reyes')
  })

  it('un propietario que no es el dueño: null, nunca el nombre del dueño', () => {
    expect(nombreDesdePropiedad(propiedad, '2')).toBeNull()
  })

  it('una propiedad sin PROPIETARIOS, o que no se pudo cargar: null', () => {
    expect(nombreDesdePropiedad({ id_propiedad: 10, id_propietario: 1 }, '1')).toBeNull()
    expect(nombreDesdePropiedad(null, '1')).toBeNull()
  })
})
