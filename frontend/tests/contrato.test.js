import { describe, it, expect } from 'vitest'
import { puedeFirmar, textoSinFirma } from '../src/utils/contrato.js'

const contrato = (cambios = {}) => ({ estado: 'activo', terminos_aceptados: false, ...cambios })

describe('puedeFirmar', () => {
  it('el inquilino firma un contrato activo sin firmar', () => {
    expect(puedeFirmar({ rol: 'inquilino', contrato: contrato() })).toBe(true)
  })

  it('no vuelve a firmar uno ya firmado', () => {
    expect(puedeFirmar({ rol: 'inquilino', contrato: contrato({ terminos_aceptados: true }) })).toBe(false)
  })

  it('no firma un contrato cancelado ni uno finalizado', () => {
    expect(puedeFirmar({ rol: 'inquilino', contrato: contrato({ estado: 'cancelado' }) })).toBe(false)
    expect(puedeFirmar({ rol: 'inquilino', contrato: contrato({ estado: 'finalizado' }) })).toBe(false)
  })

  it('el propietario nunca firma', () => {
    expect(puedeFirmar({ rol: 'propietario', contrato: contrato() })).toBe(false)
  })
})

describe('textoSinFirma', () => {
  it('activo: pendiente de firma', () => {
    expect(textoSinFirma('activo')).toBe('⏳ Pendiente de firma')
  })

  it('cancelado y finalizado: ya no se puede firmar', () => {
    expect(textoSinFirma('cancelado')).toBe('Contrato cancelado: ya no se puede firmar')
    expect(textoSinFirma('finalizado')).toBe('Contrato finalizado: ya no se puede firmar')
  })
})
