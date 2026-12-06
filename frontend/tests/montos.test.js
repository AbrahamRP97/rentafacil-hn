import { describe, it, expect } from 'vitest'
import { montoALetras } from '../src/utils/numeroALetras.js'
import { calcularCargo } from '../src/utils/comisiones.js'

describe('montoALetras', () => {
  it('usa singular y apócope para un lempira', () => {
    expect(montoALetras(1)).toBe('Un lempira con 00/100')
  })

  it('apocopa veintiuno a veintiún', () => {
    expect(montoALetras(21)).toBe('Veintiún lempiras con 00/100')
  })

  it('convierte miles, centenas y centavos', () => {
    expect(montoALetras(10500.75)).toBe('Diez mil quinientos lempiras con 75/100')
  })

  it('agrega "de" en millones exactos', () => {
    expect(montoALetras(1000000)).toBe('Un millón de lempiras con 00/100')
  })

  it('devuelve "Cero" cuando el monto es cero', () => {
    expect(montoALetras(0)).toBe('Cero lempiras con 00/100')
  })

  it('devuelve cadena vacía cuando el monto es negativo', () => {
    expect(montoALetras(-5)).toBe('')
  })

  it('usa "cien" para exactamente cien', () => {
    expect(montoALetras(100)).toBe('Cien lempiras con 00/100')
  })

  it('usa "ciento" y apocopa uno a un para ciento uno', () => {
    expect(montoALetras(101)).toBe('Ciento un lempiras con 00/100')
  })

  it('redondea los centavos y sube el monto entero', () => {
    expect(montoALetras(1999.999)).toBe('Dos mil lempiras con 00/100')
  })
})

describe('calcularCargo', () => {
  it('calcula el 5 % de un monto', () => {
    expect(calcularCargo(1000, 5)).toBe(50)
  })

  it('redondea el cargo al centavo', () => {
    expect(calcularCargo(99.99, 5)).toBe(5)
  })

  it('devuelve cero cuando el monto es negativo', () => {
    expect(calcularCargo(-100, 5)).toBe(0)
  })
})
