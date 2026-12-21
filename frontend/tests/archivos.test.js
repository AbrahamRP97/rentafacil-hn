import { describe, it, expect } from 'vitest'
import { validarImagenes } from '../src/utils/archivos.js'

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
