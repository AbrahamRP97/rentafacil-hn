import { describe, it, expect } from 'vitest'
import { validarImagenes, fallosDeSubida, avisoImagenesFallidas } from '../src/utils/archivos.js'

const MB = 1024 * 1024
const archivo = (name, type, size = 1000) => ({ name, type, size })

describe('validarImagenes', () => {
  it('acepta JPG, PNG y WEBP', () => {
    expect(validarImagenes([
      archivo('a.jpg', 'image/jpeg'),
      archivo('b.png', 'image/png'),
      archivo('c.webp', 'image/webp')
    ])).toBeNull()
  })

  it('rechaza GIF y HEIC', () => {
    expect(validarImagenes([archivo('anim.gif', 'image/gif')])).toBe('anim.gif: solo se aceptan JPG, PNG o WEBP')
    expect(validarImagenes([archivo('foto.heic', 'image/heic')])).toBe('foto.heic: solo se aceptan JPG, PNG o WEBP')
  })

  it('rechaza PDF', () => {
    expect(validarImagenes([archivo('plano.pdf', 'application/pdf')])).toBe('plano.pdf: solo se aceptan JPG, PNG o WEBP')
  })

  it('con el tipo vacío decide la extensión, sin distinguir mayúsculas', () => {
    expect(validarImagenes([archivo('FOTO.JPEG', ''), archivo('casa.Png', ''), archivo('sala.webp', '')])).toBeNull()
  })

  it('con el tipo vacío rechaza una extensión inválida o un nombre sin extensión', () => {
    expect(validarImagenes([archivo('foto.heic', '')])).toBe('foto.heic: solo se aceptan JPG, PNG o WEBP')
    expect(validarImagenes([archivo('jpg', '')])).toBe('jpg: solo se aceptan JPG, PNG o WEBP')
  })

  it('justo 5 MB pasa y 5 MB + 1 byte no', () => {
    expect(validarImagenes([archivo('foto.jpg', 'image/jpeg', 5 * MB)])).toBeNull()
    expect(validarImagenes([archivo('foto.jpg', 'image/jpeg', 5 * MB + 1)])).toBe('foto.jpg: pesa más de 5 MB')
  })

  it('respeta otro máximo', () => {
    expect(validarImagenes([archivo('foto.jpg', 'image/jpeg', 3 * MB + 1)], { maxMB: 3 })).toBe('foto.jpg: pesa más de 3 MB')
  })

  it('una lista vacía no tiene error', () => {
    expect(validarImagenes([])).toBeNull()
  })

  it('nombra el primer archivo que no sirve', () => {
    expect(validarImagenes([
      archivo('bien.jpg', 'image/jpeg'),
      archivo('grande.png', 'image/png', 6 * MB),
      archivo('anim.gif', 'image/gif')
    ])).toBe('grande.png: pesa más de 5 MB')
  })
})

describe('fallos al subir las imágenes de una propiedad nueva', () => {
  const archivos = [archivo('sala.jpg', 'image/jpeg'), archivo('cocina.png', 'image/png'), archivo('patio.webp', 'image/webp')]
  const bien = { status: 'fulfilled', value: { data: {} } }
  const conMensaje = (error) => ({ status: 'rejected', reason: { response: { status: 400, data: { error } } } })
  const deRed = { status: 'rejected', reason: new Error('Network Error') }

  it('todas bien: sin fallos ni aviso', () => {
    const fallos = fallosDeSubida(archivos, [bien, bien, bien])
    expect(fallos).toEqual([])
    expect(avisoImagenesFallidas(fallos)).toBeNull()
  })

  it('una falla con mensaje del servidor: se nombra con ese motivo', () => {
    const fallos = fallosDeSubida(archivos, [bien, conMensaje('La imagen debe ser JPG, PNG o WEBP'), bien])
    expect(fallos).toEqual([{ nombre: 'cocina.png', motivo: 'La imagen debe ser JPG, PNG o WEBP' }])
    expect(avisoImagenesFallidas(fallos)).toBe(
      'La propiedad se creó, pero no se pudieron subir algunas imágenes: cocina.png: La imagen debe ser JPG, PNG o WEBP. ' +
      'Puedes agregarlas desde «Gestionar Imagenes».'
    )
  })

  it('una falla sin mensaje del servidor: motivo genérico', () => {
    expect(fallosDeSubida(archivos, [deRed, bien, bien])).toEqual([{ nombre: 'sala.jpg', motivo: 'no se pudo subir' }])
  })

  it('varias fallan: todas aparecen, en orden', () => {
    const fallos = fallosDeSubida(archivos, [conMensaje('La imagen no puede pesar más de 5 MB'), bien, deRed])
    expect(fallos.map(f => f.nombre)).toEqual(['sala.jpg', 'patio.webp'])
    expect(avisoImagenesFallidas(fallos)).toContain(
      'sala.jpg: La imagen no puede pesar más de 5 MB; patio.webp: no se pudo subir.'
    )
  })

  it('ninguna imagen: sin fallos ni aviso', () => {
    expect(fallosDeSubida([], [])).toEqual([])
    expect(avisoImagenesFallidas([])).toBeNull()
  })
})
