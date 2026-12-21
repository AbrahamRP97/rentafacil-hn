// Rutas de mensajes: sesión, participación en la conversación y datos que salen en las respuestas.
// Monta las rutas reales con Supabase simulado; no lee .env ni sale a la red.
import { test, describe, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { simularBase, simularTablas, montarServidor } from './soporte/baseSimulada.js'

const USUARIOS = {
  'token-ana': { id: 'auth-ana', email: 'ana@prueba.hn' },
  'token-beto': { id: 'auth-beto', email: 'beto@prueba.hn' },
  'token-dueno': { id: 'auth-dueno', email: 'dueno@prueba.hn' },
  'token-otro': { id: 'auth-otro', email: 'otro@prueba.hn' },
  'token-admin': { id: 'auth-admin', email: 'admin@prueba.hn', app_metadata: { es_admin: true } }
}

// Con proyectarColumnas solo sale lo que la ruta pide: así se comprueba que no viajan datos personales
const { bd, consulta, storage } = simularTablas({
  llaves: {
    propietarios: 'id_propietario', inquilinos: 'id_inquilino', propiedades: 'id_propiedad',
    reservas: 'id_reserva', mensajes: 'id_mensaje'
  },
  proyectarColumnas: true
})

let tablas
let accesos
let tablaCaida

const persona = (nombre, apellido, auth) => ({
  nombre, apellido, auth_user_id: auth, email: `${auth}@prueba.hn`, dni: `0801-${auth}`, telefono: '9999-0000',
  foto_url: `https://simulado/${auth}.png`, ciudad: 'Tegucigalpa', biografia: 'Texto'
})

// Ana (inquilina 1) conversa con el dueño (propietario 1) sobre la 10 y la 11 (archivada), y con el
// otro (propietario 2) sobre la 20. Beto (inquilino 2) conversa con el otro sobre la 20. La 12 no tiene
// mensajes. Los mensajes van desordenados a propósito: la ruta debe ordenarlos
function reiniciar() {
  tablas = {
    propietarios: [
      { id_propietario: 1, ...persona('Dora', 'Dueña', 'auth-dueno') },
      { id_propietario: 2, ...persona('Omar', 'Otro', 'auth-otro') }
    ],
    inquilinos: [
      { id_inquilino: 1, ...persona('Ana', 'Paz', 'auth-ana') },
      { id_inquilino: 2, ...persona('Beto', 'Cruz', 'auth-beto') },
      { id_inquilino: 3, ...persona('Ciro', 'Luna', 'auth-ciro') }
    ],
    propiedades: [
      { id_propiedad: 10, id_propietario: 1, titulo: 'Casa Centro', descripcion: 'Amplia', precio_mensual: 10000, archivada: false },
      { id_propiedad: 11, id_propietario: 1, titulo: 'Casa Vieja', descripcion: 'Archivada', precio_mensual: 8000, archivada: true },
      { id_propiedad: 12, id_propietario: 1, titulo: 'Casa Nueva', descripcion: 'Sin mensajes', precio_mensual: 9000, archivada: false },
      { id_propiedad: 20, id_propietario: 2, titulo: 'Apartamento Sur', descripcion: 'Pequeño', precio_mensual: 7000, archivada: false }
    ],
    reservas: [
      { id_reserva: 100, id_propiedad: 10, id_inquilino: 2, estado: 'pendiente' }
    ],
    mensajes: [
      { id_mensaje: 1, id_propiedad: 10, id_propietario: 1, id_inquilino: 1, remitente: 'inquilino', contenido: 'Hola', leido: true, created_at: '2026-12-01T10:00:00.000Z' },
      { id_mensaje: 3, id_propiedad: 10, id_propietario: 1, id_inquilino: 1, remitente: 'inquilino', contenido: '¿Hay parqueo?', leido: false, created_at: '2026-12-01T12:00:00.000Z' },
      { id_mensaje: 2, id_propiedad: 10, id_propietario: 1, id_inquilino: 1, remitente: 'propietario', contenido: 'Bienvenida', leido: false, created_at: '2026-12-01T11:00:00.000Z' },
      { id_mensaje: 4, id_propiedad: 20, id_propietario: 2, id_inquilino: 2, remitente: 'inquilino', contenido: 'Soy Beto', leido: false, created_at: '2026-12-02T10:00:00.000Z' },
      { id_mensaje: 5, id_propiedad: 11, id_propietario: 1, id_inquilino: 1, remitente: 'propietario', contenido: 'La archivé', leido: false, created_at: '2026-11-01T10:00:00.000Z' },
      { id_mensaje: 6, id_propiedad: 20, id_propietario: 2, id_inquilino: 1, remitente: 'inquilino', contenido: 'Consulta por la 20', leido: false, created_at: '2026-12-03T10:00:00.000Z' }
    ]
  }
  accesos = []
  Object.assign(bd, { tablas, accesos, subidas: [] })
  tablaCaida = null
}

bd.fallo = ({ tabla }) => (tabla === tablaCaida ? { message: 'fallo de la base' } : null)

simularBase({ usuarios: USUARIOS, from: consulta, storage })

const pedir = montarServidor({ '/mensajes': (await import('../src/routes/mensajes.js')).default })

beforeEach(reiniciar)

const soloPerfiles = () => accesos.every(a => ['inquilinos', 'propietarios'].includes(a.tabla) && a.accion === 'select')
const copia = () => structuredClone(tablas)
const DATOS_PERSONALES = /email|dni|telefono|auth_user_id|foto_url|ciudad|biografia|@prueba|0801-/

const NO_ENCONTRADA = { error: 'Conversación no encontrada' }

// Las tres lecturas: quién no tiene el perfil que piden y una petición válida de cada una
const LECTURAS = [
  { ruta: '/mensajes/conversaciones/propietario/1', sinPerfil: ['token-ana', 'token-admin'] },
  { ruta: '/mensajes/conversaciones/inquilino/1', sinPerfil: ['token-dueno', 'token-admin'] },
  { ruta: '/mensajes/10/1/1', sinPerfil: ['token-admin'] }
]

describe('lecturas de mensajes: sesión y perfil', () => {
  for (const { ruta, sinPerfil } of LECTURAS) {
    for (const [caso, token] of [['sin token', undefined], ['con token inválido', 'token-falso']]) {
      test(`GET ${ruta} ${caso} responde 401 y no consulta nada`, async () => {
        const antes = copia()
        const { estado } = await pedir('GET', ruta, { token })
        assert.equal(estado, 401)
        assert.deepEqual(accesos, [])
        assert.deepEqual(tablas, antes)
      })
    }

    for (const token of sinPerfil) {
      test(`GET ${ruta} con ${token} responde 403 y solo consulta los perfiles`, async () => {
        const { estado } = await pedir('GET', ruta, { token })
        assert.equal(estado, 403)
        assert.ok(soloPerfiles())
      })
    }
  }

  test('si falla la consulta del perfil responde 500 sin leer mensajes', async () => {
    tablaCaida = 'propietarios'
    const { estado, datos } = await pedir('GET', '/mensajes/conversaciones/propietario/1', { token: 'token-dueno' })
    assert.equal(estado, 500)
    assert.match(datos.error, /No se pudo comprobar tu perfil/)
    assert.ok(!accesos.some(a => a.tabla === 'mensajes'))
  })
})

describe('GET /mensajes/conversaciones/propietario/:id', () => {
  test('el dueño ve sus conversaciones agrupadas, de la más reciente a la más antigua', async () => {
    const { estado, datos } = await pedir('GET', '/mensajes/conversaciones/propietario/1', { token: 'token-dueno' })
    assert.equal(estado, 200)
    assert.deepEqual(datos, [
      {
        id_propiedad: 10,
        id_inquilino: 1,
        propiedad: { titulo: 'Casa Centro' },
        inquilino: { nombre: 'Ana', apellido: 'Paz' },
        ultimo_mensaje: { remitente: 'inquilino', contenido: '¿Hay parqueo?', created_at: '2026-12-01T12:00:00.000Z' },
        // Solo cuenta lo que envió el inquilino y sigue sin leer: el 3, no el 1 (leído) ni el 2 (suyo)
        no_leidos: 1
      },
      {
        id_propiedad: 11,
        id_inquilino: 1,
        propiedad: { titulo: 'Casa Vieja' },
        inquilino: { nombre: 'Ana', apellido: 'Paz' },
        ultimo_mensaje: { remitente: 'propietario', contenido: 'La archivé', created_at: '2026-11-01T10:00:00.000Z' },
        no_leidos: 0
      }
    ])
  })

  test('no devuelve datos personales del inquilino ni de la propiedad', async () => {
    const { datos } = await pedir('GET', '/mensajes/conversaciones/propietario/1', { token: 'token-dueno' })
    assert.doesNotMatch(JSON.stringify(datos), DATOS_PERSONALES)
    assert.doesNotMatch(JSON.stringify(datos), /descripcion|precio_mensual/)
  })

  for (const [caso, id] of [['ajeno', '2'], ['inexistente', '999'], ['inválido', 'abc']]) {
    test(`con un id ${caso} responde el mismo 404 sin leer mensajes`, async () => {
      const { estado, datos } = await pedir('GET', `/mensajes/conversaciones/propietario/${id}`, { token: 'token-dueno' })
      assert.equal(estado, 404)
      assert.deepEqual(datos, NO_ENCONTRADA)
      assert.ok(soloPerfiles())
    })
  }

  test('el otro ve solo las suyas, y sin mensajes responde []', async () => {
    const { estado, datos } = await pedir('GET', '/mensajes/conversaciones/propietario/2', { token: 'token-otro' })
    assert.equal(estado, 200)
    // El otro solo recibe mensajes de inquilinos en la 20
    assert.deepEqual(datos.map(c => [c.id_propiedad, c.id_inquilino, c.no_leidos]), [[20, 1, 1], [20, 2, 1]])
    tablas.mensajes = []
    const vacio = await pedir('GET', '/mensajes/conversaciones/propietario/2', { token: 'token-otro' })
    assert.deepEqual(vacio.datos, [])
  })

  test('si falla la base responde 500', async () => {
    tablaCaida = 'mensajes'
    const { estado, datos } = await pedir('GET', '/mensajes/conversaciones/propietario/1', { token: 'token-dueno' })
    assert.equal(estado, 500)
    assert.equal(datos.error, 'fallo de la base')
  })
})

describe('GET /mensajes/conversaciones/inquilino/:id', () => {
  test('Ana ve sus conversaciones agrupadas, de la más reciente a la más antigua', async () => {
    const { estado, datos } = await pedir('GET', '/mensajes/conversaciones/inquilino/1', { token: 'token-ana' })
    assert.equal(estado, 200)
    assert.deepEqual(datos, [
      {
        id_propiedad: 20,
        id_propietario: 2,
        propiedad: { titulo: 'Apartamento Sur' },
        propietario: { nombre: 'Omar', apellido: 'Otro' },
        ultimo_mensaje: { remitente: 'inquilino', contenido: 'Consulta por la 20', created_at: '2026-12-03T10:00:00.000Z' },
        no_leidos: 0
      },
      {
        id_propiedad: 10,
        id_propietario: 1,
        propiedad: { titulo: 'Casa Centro' },
        propietario: { nombre: 'Dora', apellido: 'Dueña' },
        ultimo_mensaje: { remitente: 'inquilino', contenido: '¿Hay parqueo?', created_at: '2026-12-01T12:00:00.000Z' },
        no_leidos: 1
      },
      {
        id_propiedad: 11,
        id_propietario: 1,
        propiedad: { titulo: 'Casa Vieja' },
        propietario: { nombre: 'Dora', apellido: 'Dueña' },
        ultimo_mensaje: { remitente: 'propietario', contenido: 'La archivé', created_at: '2026-11-01T10:00:00.000Z' },
        no_leidos: 1
      }
    ])
  })

  test('no devuelve datos personales del propietario ni de la propiedad', async () => {
    const { datos } = await pedir('GET', '/mensajes/conversaciones/inquilino/1', { token: 'token-ana' })
    assert.doesNotMatch(JSON.stringify(datos), DATOS_PERSONALES)
    assert.doesNotMatch(JSON.stringify(datos), /descripcion|precio_mensual/)
  })

  for (const [caso, id] of [['ajeno', '2'], ['inexistente', '999'], ['inválido', 'abc']]) {
    test(`con un id ${caso} responde el mismo 404 sin leer mensajes`, async () => {
      const { estado, datos } = await pedir('GET', `/mensajes/conversaciones/inquilino/${id}`, { token: 'token-ana' })
      assert.equal(estado, 404)
      assert.deepEqual(datos, NO_ENCONTRADA)
      assert.ok(soloPerfiles())
    })
  }

  test('si falla la base responde 500', async () => {
    tablaCaida = 'mensajes'
    const { estado, datos } = await pedir('GET', '/mensajes/conversaciones/inquilino/1', { token: 'token-ana' })
    assert.equal(estado, 500)
    assert.equal(datos.error, 'fallo de la base')
  })
})

describe('GET /mensajes/:id_propiedad/:id_propietario/:id_inquilino', () => {
  for (const token of ['token-ana', 'token-dueno']) {
    test(`${token} lee la conversación en orden y solo con las columnas del chat`, async () => {
      const { estado, datos } = await pedir('GET', '/mensajes/10/1/1', { token })
      assert.equal(estado, 200)
      assert.deepEqual(datos, [
        { id_mensaje: 1, remitente: 'inquilino', contenido: 'Hola', leido: true, created_at: '2026-12-01T10:00:00.000Z' },
        { id_mensaje: 2, remitente: 'propietario', contenido: 'Bienvenida', leido: false, created_at: '2026-12-01T11:00:00.000Z' },
        { id_mensaje: 3, remitente: 'inquilino', contenido: '¿Hay parqueo?', leido: false, created_at: '2026-12-01T12:00:00.000Z' }
      ])
    })
  }

  test('no consulta la propiedad: basta con ser parte de la conversación', async () => {
    await pedir('GET', '/mensajes/10/1/1', { token: 'token-ana' })
    assert.ok(accesos.every(a => ['inquilinos', 'propietarios', 'mensajes'].includes(a.tabla) && a.accion === 'select'))
  })

  test('una conversación sin mensajes en la que el usuario es parte responde [] (primer contacto)', async () => {
    const { estado, datos } = await pedir('GET', '/mensajes/12/1/1', { token: 'token-ana' })
    assert.equal(estado, 200)
    assert.deepEqual(datos, [])
  })

  for (const [caso, token, ruta] of [
    ['Ana en la conversación de Beto', 'token-ana', '/mensajes/20/2/2'],
    ['el dueño en una conversación del otro', 'token-dueno', '/mensajes/20/2/1'],
    ['Ana con el id de otro inquilino', 'token-ana', '/mensajes/10/1/3'],
    ['una conversación inexistente ajena', 'token-beto', '/mensajes/999/999/999'],
    ['un id inválido', 'token-ana', '/mensajes/abc/1/1'],
    ['un id cero', 'token-ana', '/mensajes/10/1/0'],
    ['un id negativo', 'token-dueno', '/mensajes/10/-1/1']
  ]) {
    test(`${caso} responde el mismo 404 sin leer mensajes`, async () => {
      const { estado, datos } = await pedir('GET', ruta, { token })
      assert.equal(estado, 404)
      assert.deepEqual(datos, NO_ENCONTRADA)
      assert.ok(soloPerfiles())
    })
  }

  test('si falla la base responde 500', async () => {
    tablaCaida = 'mensajes'
    const { estado, datos } = await pedir('GET', '/mensajes/10/1/1', { token: 'token-ana' })
    assert.equal(estado, 500)
    assert.equal(datos.error, 'fallo de la base')
  })
})
