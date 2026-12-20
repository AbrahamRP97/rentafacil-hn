// Orígenes que acepta CORS (utils/origenes.js). Prueba unitaria: no lee .env ni sale a la red.
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { origenPermitido } from '../src/utils/origenes.js'

describe('origenPermitido', () => {
  const permitidos = {
    'dominio nuevo': 'https://rentuani.vercel.app',
    'dominio anterior, durante la transición': 'https://rentafacil-hn.vercel.app',
    'desarrollo local': 'http://localhost:5173',
    'preview de Vercel del proyecto': 'https://rentafacil-hn-git-main-abc123-ceutec.vercel.app'
  }
  for (const [caso, origen] of Object.entries(permitidos)) {
    test(`acepta ${caso}`, () => assert.equal(origenPermitido(origen), true))
  }

  test('acepta peticiones sin Origin (curl, health checks, servidor a servidor)', () => {
    assert.equal(origenPermitido(undefined), true)
  })

  const rechazados = {
    'un dominio ajeno': 'https://ejemplo.com',
    'el dominio nuevo sin https': 'http://rentuani.vercel.app',
    'un dominio que solo empieza como el nuevo': 'https://rentuani.vercel.app.evil.com',
    'un preview de otro proyecto': 'https://otro-abc-ceutec.vercel.app'
  }
  for (const [caso, origen] of Object.entries(rechazados)) {
    test(`rechaza ${caso}`, () => assert.equal(origenPermitido(origen), false))
  }
})
