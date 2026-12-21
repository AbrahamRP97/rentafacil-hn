// Subidas de archivos del inquilino y del perfil: comprobantes de transferencia y foto de perfil.
// Monta las rutas reales con Supabase simulado; no lee .env ni sale a la red.
import { test, describe, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { simularBase, simularTablas, montarServidor } from './soporte/baseSimulada.js'

const USUARIOS = {
  'token-ana': { id: 'auth-ana', email: 'ana@prueba.hn' },
  'token-beto': { id: 'auth-beto', email: 'beto@prueba.hn' },
  'token-dueno': { id: 'auth-dueno', email: 'dueno@prueba.hn' },
  'token-nadie': { id: 'auth-nadie', email: 'nadie@prueba.hn' },
  'token-admin': { id: 'auth-admin', email: 'admin@prueba.hn', app_metadata: { es_admin: true } }
}

const { bd, consulta, storage } = simularTablas({
  llaves: { propietarios: 'id_propietario', inquilinos: 'id_inquilino', reservas: 'id_reserva', contratos: 'id_contrato' }
})

let tablas
let accesos
let subidas

const FOTO_ANTERIOR = 'https://simulado/storage/v1/object/public/fotos-perfil/auth-ana-1.jpg'

// Ana (inquilina 1) tiene el contrato 1 y una foto; Beto (inquilino 2), el contrato 2
function reiniciar() {
  tablas = {
    propietarios: [{ id_propietario: 1, auth_user_id: 'auth-dueno', email: 'dueno@prueba.hn', foto_url: null }],
    inquilinos: [
      { id_inquilino: 1, auth_user_id: 'auth-ana', email: 'ana@prueba.hn', foto_url: FOTO_ANTERIOR },
      { id_inquilino: 2, auth_user_id: 'auth-beto', email: 'beto@prueba.hn', foto_url: null }
    ],
    reservas: [
      { id_reserva: 100, id_propiedad: 10, id_inquilino: 1, estado: 'aprobada' },
      { id_reserva: 200, id_propiedad: 20, id_inquilino: 2, estado: 'aprobada' }
    ],
    contratos: [
      { id_contrato: 1, id_reserva: 100, estado: 'activo' },
      { id_contrato: 2, id_reserva: 200, estado: 'activo' }
    ]
  }
  accesos = []
  subidas = []
  Object.assign(bd, { tablas, accesos, subidas })
}

simularBase({ usuarios: USUARIOS, from: consulta, storage })

const rutas = {}
for (const nombre of ['comprobantes', 'perfil']) {
  rutas[`/${nombre}`] = (await import(`../src/routes/${nombre}.js`)).default
}
const pedir = montarServidor(rutas)

beforeEach(reiniciar)

const deStorage = () => accesos.filter(a => a.tabla.startsWith('storage:'))
const MB = 1024 * 1024

const FIRMA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const ARCHIVOS = {
  png: Buffer.from([...FIRMA_PNG, 0, 0, 0, 0, 0, 0, 0, 0]),
  jpg: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]),
  webp: Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(4)]),
  pdf: Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n1 0 obj\n', 'latin1'),
  gif: Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(10)]),
  texto: Buffer.from('esto no es una imagen')
}
const TIPOS = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' }

// Archivo de un tamaño dado con la firma PNG al inicio
const pngDe = (bytes) => Buffer.concat([ARCHIVOS.png, Buffer.alloc(bytes - ARCHIVOS.png.length)])

// El mismo orden que MisReservas.jsx: primero el archivo y después id_contrato
function comprobante({ id_contrato = 1, contenido = ARCHIVOS.png, nombre = 'captura.png', tipo = 'image/png' } = {}) {
  const datos = new FormData()
  if (contenido) datos.append('comprobante', new Blob([contenido], { type: tipo }), nombre)
  if (id_contrato !== null) datos.append('id_contrato', String(id_contrato))
  return datos
}

function foto({ contenido = ARCHIVOS.png, nombre = 'foto.png', tipo = 'image/png' } = {}) {
  const datos = new FormData()
  if (contenido) datos.append('foto', new Blob([contenido], { type: tipo }), nombre)
  return datos
}

const subirComprobante = (token, opciones) => pedir('POST', '/comprobantes/upload', { token, cuerpo: comprobante(opciones) })
const subirFoto = (token, opciones) => pedir('POST', '/perfil/foto', { token, cuerpo: foto(opciones) })

describe('POST /comprobantes/upload', () => {
  test('sin token o con token inválido: 401 antes de leer el archivo, aunque pase de 5 MB', async () => {
    for (const token of [undefined, 'token-falso']) {
      assert.equal((await subirComprobante(token, { contenido: pngDe(5 * MB + 1) })).estado, 401)
    }
    assert.deepEqual(accesos, [])
  })

  test('sin perfil de inquilino (anfitrión o administrador): 403 sin tocar Storage ni contratos', async () => {
    for (const token of ['token-dueno', 'token-admin']) {
      assert.equal((await subirComprobante(token)).estado, 403)
    }
    assert.ok(accesos.every(a => a.tabla === 'inquilinos' && a.accion === 'select'))
  })

  test('contrato ajeno o inexistente: el mismo 404 sin tocar Storage', async () => {
    const ajeno = await subirComprobante('token-ana', { id_contrato: 2 })
    const inexistente = await subirComprobante('token-ana', { id_contrato: 999 })
    assert.equal(ajeno.estado, 404)
    assert.deepEqual(ajeno, inexistente)
    assert.deepEqual(deStorage(), [])
  })

  test('sin id_contrato: 400 sin consultar el contrato ni tocar Storage', async () => {
    assert.equal((await subirComprobante('token-ana', { id_contrato: null })).estado, 400)
    assert.ok(!accesos.some(a => a.tabla === 'contratos'))
    assert.deepEqual(deStorage(), [])
  })

  test('sin archivo: 400 sin tocar Storage', async () => {
    assert.equal((await subirComprobante('token-ana', { contenido: null })).estado, 400)
    assert.deepEqual(deStorage(), [])
  })

  for (const [caso, contenido] of [['un texto con nombre .png', ARCHIVOS.texto], ['un GIF', ARCHIVOS.gif]]) {
    test(`${caso}: 400 sin tocar Storage`, async () => {
      const { estado, datos } = await subirComprobante('token-ana', { contenido })
      assert.equal(estado, 400)
      assert.equal(datos.error, 'El comprobante debe ser una imagen JPG, PNG o WEBP, o un PDF')
      assert.deepEqual(deStorage(), [])
    })
  }

  for (const formato of ['pdf', 'png', 'jpg', 'webp']) {
    test(`${formato}: el tipo y la extensión salen de los bytes, no del nombre ni del MIME`, async () => {
      const { estado, datos } = await subirComprobante('token-ana', {
        id_contrato: '1', contenido: ARCHIVOS[formato], nombre: 'virus.exe', tipo: 'application/x-msdownload'
      })
      assert.equal(estado, 201)
      assert.equal(subidas.length, 1)
      assert.match(subidas[0].nombre, new RegExp(String.raw`^contrato-1-\d+-[0-9a-f-]{36}\.${formato}$`))
      assert.equal(subidas[0].opciones.contentType, TIPOS[formato])
      assert.equal(datos.url, `https://simulado/comprobantes-pago/${subidas[0].nombre}`)
    })
  }

  test('más de 5 MB: 413 en JSON sin tocar Storage', async () => {
    const { estado, datos } = await subirComprobante('token-ana', { contenido: pngDe(5 * MB + 1) })
    assert.equal(estado, 413)
    assert.equal(datos.error, 'El comprobante no puede pesar más de 5 MB')
    assert.deepEqual(deStorage(), [])
  })

  // Busboy da por superado el límite al alcanzarlo: el máximo real es un byte menos
  test('5 MB menos un byte se acepta', async () => {
    assert.equal((await subirComprobante('token-ana', { contenido: pngDe(5 * MB - 1) })).estado, 201)
  })
})

describe('POST /perfil/foto', () => {
  const fila = () => tablas.inquilinos[0]

  test('sin token o con token inválido: 401 antes de leer el archivo, aunque pase de 3 MB', async () => {
    for (const token of [undefined, 'token-falso']) {
      assert.equal((await subirFoto(token, { contenido: pngDe(3 * MB + 1) })).estado, 401)
    }
    assert.deepEqual(accesos, [])
  })

  test('sin perfil: 404 antes de leer el archivo, aunque pase de 3 MB', async () => {
    const { estado, datos } = await subirFoto('token-nadie', { contenido: pngDe(3 * MB + 1) })
    assert.equal(estado, 404)
    assert.equal(datos.error, 'No se encontró tu perfil')
    assert.deepEqual(deStorage(), [])
  })

  test('sin archivo: 400 sin tocar Storage', async () => {
    assert.equal((await subirFoto('token-ana', { contenido: null })).estado, 400)
    assert.deepEqual(deStorage(), [])
  })

  for (const [caso, contenido] of [['un texto con nombre .png', ARCHIVOS.texto], ['un GIF', ARCHIVOS.gif], ['un PDF', ARCHIVOS.pdf]]) {
    test(`${caso}: 400 sin tocar Storage ni la foto guardada`, async () => {
      const { estado, datos } = await subirFoto('token-ana', { contenido })
      assert.equal(estado, 400)
      assert.equal(datos.error, 'La foto debe ser JPG, PNG o WEBP')
      assert.deepEqual(deStorage(), [])
      assert.equal(fila().foto_url, FOTO_ANTERIOR)
    })
  }

  for (const formato of ['png', 'jpg', 'webp']) {
    test(`${formato}: el tipo y la extensión salen de los bytes; reemplaza la foto anterior`, async () => {
      const { estado, datos } = await subirFoto('token-ana', { contenido: ARCHIVOS[formato], nombre: 'virus.exe', tipo: 'application/x-msdownload' })
      assert.equal(estado, 200)
      assert.equal(subidas.length, 1)
      assert.match(subidas[0].nombre, new RegExp(String.raw`^auth-ana-\d+\.${formato}$`))
      assert.equal(subidas[0].opciones.contentType, TIPOS[formato])
      assert.equal(fila().foto_url, `https://simulado/fotos-perfil/${subidas[0].nombre}`)
      assert.equal(datos.perfil.foto_url, fila().foto_url)
      assert.ok(accesos.some(a => a.tabla === 'storage:fotos-perfil' && a.accion === 'remove'))
    })
  }

  test('el anfitrión también cambia su foto', async () => {
    assert.equal((await subirFoto('token-dueno')).estado, 200)
    assert.match(tablas.propietarios[0].foto_url, /auth-dueno-\d+\.png$/)
  })

  test('más de 3 MB: 413 en JSON sin tocar Storage', async () => {
    const { estado, datos } = await subirFoto('token-ana', { contenido: pngDe(3 * MB + 1) })
    assert.equal(estado, 413)
    assert.equal(datos.error, 'La foto no puede pesar más de 3 MB')
    assert.deepEqual(deStorage(), [])
  })
})
