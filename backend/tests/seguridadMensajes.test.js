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
// Con tablaCaida, falla solo esta acción de esa tabla ('select', 'insert'...); null: todas
let accionCaida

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
  accionCaida = null
}

bd.fallo = ({ tabla, accion }) =>
  (tabla === tablaCaida && (!accionCaida || accion === accionCaida) ? { message: 'fallo de la base' } : null)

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

const efectos = () => accesos.filter(a => a.accion !== 'select')
const ESCRITURAS = [
  { metodo: 'POST', ruta: '/mensajes', cuerpo: { id_propiedad: 12, id_propietario: 1, id_inquilino: 1, contenido: 'Hola' } },
  { metodo: 'PUT', ruta: '/mensajes/marcar-leido', cuerpo: { id_propiedad: 10, id_propietario: 1, id_inquilino: 1 } }
]

describe('escrituras de mensajes: sesión y perfil', () => {
  for (const { metodo, ruta, cuerpo } of ESCRITURAS) {
    for (const [caso, token] of [['sin token', undefined], ['con token inválido', 'token-falso']]) {
      test(`${metodo} ${ruta} ${caso} responde 401 y no toca la base`, async () => {
        const antes = copia()
        const { estado } = await pedir(metodo, ruta, { token, cuerpo })
        assert.equal(estado, 401)
        assert.deepEqual(accesos, [])
        assert.deepEqual(tablas, antes)
      })
    }

    test(`${metodo} ${ruta} con el admin sin perfil responde 403 y solo consulta los perfiles`, async () => {
      const antes = copia()
      const { estado } = await pedir(metodo, ruta, { token: 'token-admin', cuerpo })
      assert.equal(estado, 403)
      assert.ok(soloPerfiles())
      assert.deepEqual(tablas, antes)
    })
  }
})

describe('POST /mensajes', () => {
  const BASE = { id_propiedad: 12, id_propietario: 1, id_inquilino: 1, contenido: 'Hola' }
  const ultimo = () => tablas.mensajes.at(-1)

  test('Ana abre una conversación nueva sobre una propiedad activa (primer contacto)', async () => {
    const { estado, datos } = await pedir('POST', '/mensajes', { token: 'token-ana', cuerpo: { ...BASE, contenido: '  ¿Sigue disponible?  ' } })
    assert.equal(estado, 201)
    // Solo las columnas del chat; created_at lo pone la base y el simulador no lo tiene
    assert.deepEqual(datos, { id_mensaje: 900, remitente: 'inquilino', contenido: '¿Sigue disponible?', leido: false })
    assert.deepEqual(ultimo(), {
      id_mensaje: 900, id_propiedad: 12, id_propietario: 1, id_inquilino: 1, remitente: 'inquilino', contenido: '¿Sigue disponible?', leido: false
    })
    // Una propiedad activa no exige relación: no se cuentan mensajes ni reservas
    assert.ok(!accesos.some(a => a.tabla === 'reservas'))
  })

  test('no se puede falsificar remitente, leido, created_at ni id_mensaje', async () => {
    const cuerpo = { ...BASE, remitente: 'propietario', leido: true, created_at: '2000-01-01T00:00:00.000Z', id_mensaje: 1, extra: 'x' }
    const { estado } = await pedir('POST', '/mensajes', { token: 'token-ana', cuerpo })
    assert.equal(estado, 201)
    assert.deepEqual(ultimo(), {
      id_mensaje: 900, id_propiedad: 12, id_propietario: 1, id_inquilino: 1, remitente: 'inquilino', contenido: 'Hola', leido: false
    })
    assert.equal(tablas.mensajes.filter(m => m.id_mensaje === 1).length, 1)
    assert.equal(tablas.mensajes.find(m => m.id_mensaje === 1).contenido, 'Hola')
  })

  test('acepta los ids como texto, como los envía el chat desde la URL', async () => {
    const { estado } = await pedir('POST', '/mensajes', { token: 'token-ana', cuerpo: { ...BASE, id_propiedad: '12', id_propietario: '1', id_inquilino: '1' } })
    assert.equal(estado, 201)
    assert.equal(ultimo().id_propiedad, 12)
  })

  test('el dueño responde en una conversación con mensajes previos, aunque diga ser inquilino', async () => {
    const cuerpo = { id_propiedad: 10, id_propietario: 1, id_inquilino: 1, contenido: 'Sí hay parqueo', remitente: 'inquilino' }
    const { estado, datos } = await pedir('POST', '/mensajes', { token: 'token-dueno', cuerpo })
    assert.equal(estado, 201)
    assert.equal(datos.remitente, 'propietario')
    assert.equal(ultimo().remitente, 'propietario')
  })

  test('el dueño escribe a un inquilino con reserva de su propiedad y sin mensajes previos', async () => {
    const cuerpo = { id_propiedad: 10, id_propietario: 1, id_inquilino: 2, contenido: 'Tu solicitud fue aprobada' }
    const { estado } = await pedir('POST', '/mensajes', { token: 'token-dueno', cuerpo })
    assert.equal(estado, 201)
    assert.deepEqual(ultimo(), {
      id_mensaje: 900, id_propiedad: 10, id_propietario: 1, id_inquilino: 2, remitente: 'propietario', contenido: 'Tu solicitud fue aprobada', leido: false
    })
  })

  test('Ana sigue una conversación existente sobre una propiedad archivada', async () => {
    const { estado } = await pedir('POST', '/mensajes', { token: 'token-ana', cuerpo: { ...BASE, id_propiedad: 11 } })
    assert.equal(estado, 201)
  })

  test('Beto escribe sobre una propiedad archivada si tiene una reserva de ella', async () => {
    tablas.reservas.push({ id_reserva: 101, id_propiedad: 11, id_inquilino: 2, estado: 'cancelada' })
    const { estado } = await pedir('POST', '/mensajes', { token: 'token-beto', cuerpo: { ...BASE, id_propiedad: 11, id_inquilino: 2 } })
    assert.equal(estado, 201)
  })

  test('4000 caracteres pasan, contados después de recortar los espacios', async () => {
    const texto = 'a'.repeat(4000)
    const { estado } = await pedir('POST', '/mensajes', { token: 'token-ana', cuerpo: { ...BASE, contenido: `  ${texto}  ` } })
    assert.equal(estado, 201)
    assert.equal(ultimo().contenido, texto)
  })

  for (const [caso, cambios, error] of [
    ['sin cuerpo', null, 'Faltan campos obligatorios'],
    ['sin contenido', { contenido: undefined }, 'Faltan campos obligatorios'],
    ['con contenido vacío', { contenido: '' }, 'Faltan campos obligatorios'],
    ['sin id_propiedad', { id_propiedad: undefined }, 'Faltan campos obligatorios'],
    ['con id_inquilino null', { id_inquilino: null }, 'Faltan campos obligatorios'],
    ['con un id de texto', { id_propiedad: 'abc' }, 'Los datos de la conversación no son válidos'],
    ['con un id cero', { id_propietario: 0 }, 'Los datos de la conversación no son válidos'],
    ['con un id negativo', { id_inquilino: -1 }, 'Los datos de la conversación no son válidos'],
    ['con un id decimal', { id_propiedad: 1.5 }, 'Los datos de la conversación no son válidos'],
    ['con contenido numérico', { contenido: 5 }, 'El mensaje debe ser texto'],
    ['con contenido objeto', { contenido: { texto: 'Hola' } }, 'El mensaje debe ser texto'],
    ['con contenido lista', { contenido: ['Hola'] }, 'El mensaje debe ser texto'],
    ['con solo espacios', { contenido: '   \n ' }, 'El mensaje no puede estar vacío'],
    ['con 4001 caracteres', { contenido: 'a'.repeat(4001) }, 'El mensaje no puede pasar de 4000 caracteres']
  ]) {
    test(`${caso} responde 400 sin consultar mensajes, propiedades ni reservas`, async () => {
      const antes = copia()
      const cuerpo = cambios ? { ...BASE, ...cambios } : {}
      const { estado, datos } = await pedir('POST', '/mensajes', { token: 'token-ana', cuerpo })
      assert.equal(estado, 400)
      assert.deepEqual(datos, { error })
      assert.ok(soloPerfiles())
      assert.deepEqual(tablas, antes)
    })
  }

  for (const [caso, token, cambios] of [
    ['Ana con el id de otro inquilino', 'token-ana', { id_inquilino: 2 }],
    ['Ana con una propiedad de otro propietario', 'token-ana', { id_propiedad: 10, id_propietario: 2 }],
    ['Ana con una propiedad inexistente', 'token-ana', { id_propiedad: 999 }],
    ['el dueño con una propiedad del otro', 'token-dueno', { id_propiedad: 20 }],
    ['el dueño haciéndose pasar por el otro', 'token-dueno', { id_propiedad: 20, id_propietario: 2 }],
    ['el dueño a un inquilino sin mensajes ni reservas (D1)', 'token-dueno', { id_propiedad: 10, id_inquilino: 3 }],
    ['el dueño a Ana en una propiedad sin relación (D1)', 'token-dueno', { id_propiedad: 12 }],
    ['Beto en una propiedad archivada sin relación (D2)', 'token-beto', { id_propiedad: 11, id_inquilino: 2 }]
  ]) {
    test(`${caso} responde el mismo 404 sin escribir`, async () => {
      const antes = copia()
      const { estado, datos } = await pedir('POST', '/mensajes', { token, cuerpo: { ...BASE, ...cambios } })
      assert.equal(estado, 404)
      assert.deepEqual(datos, NO_ENCONTRADA)
      assert.deepEqual(efectos(), [])
      assert.deepEqual(tablas, antes)
    })
  }

  for (const [caso, tabla, accion, token, cuerpo] of [
    ['la consulta de la propiedad', 'propiedades', null, 'token-ana', BASE],
    ['el conteo de mensajes previos', 'mensajes', 'select', 'token-dueno', { ...BASE, id_propiedad: 10, id_inquilino: 2 }],
    ['el conteo de reservas', 'reservas', null, 'token-dueno', { ...BASE, id_propiedad: 10, id_inquilino: 2 }],
    ['el insert', 'mensajes', 'insert', 'token-ana', BASE]
  ]) {
    test(`si falla ${caso} responde 500 sin escribir`, async () => {
      tablaCaida = tabla
      accionCaida = accion
      const antes = copia()
      const { estado, datos } = await pedir('POST', '/mensajes', { token, cuerpo })
      assert.equal(estado, 500)
      assert.equal(datos.error, 'fallo de la base')
      assert.deepEqual(tablas, antes)
    })
  }
})

describe('PUT /mensajes/marcar-leido', () => {
  const CONVERSACION = { id_propiedad: 10, id_propietario: 1, id_inquilino: 1 }
  const leidos = () => Object.fromEntries(tablas.mensajes.map(m => [m.id_mensaje, m.leido]))
  const ANTES = { 1: true, 2: false, 3: false, 4: false, 5: false, 6: false }

  test('Ana marca solo lo que le envió el dueño en esa conversación, aunque pida marcar lo suyo', async () => {
    const { estado, datos } = await pedir('PUT', '/mensajes/marcar-leido', {
      token: 'token-ana', cuerpo: { ...CONVERSACION, remitente_a_marcar: 'inquilino' }
    })
    assert.equal(estado, 200)
    assert.deepEqual(datos, { message: 'Mensajes marcados como leídos' })
    // El 2 es del dueño en la conversación; el 3 es suyo; el 5 es del dueño, pero de la conversación de la 11
    assert.deepEqual(leidos(), { ...ANTES, 2: true })
  })

  test('el dueño marca solo lo que le envió Ana en esa conversación, aunque pida marcar lo suyo', async () => {
    const { estado } = await pedir('PUT', '/mensajes/marcar-leido', {
      token: 'token-dueno', cuerpo: { ...CONVERSACION, remitente_a_marcar: 'propietario' }
    })
    assert.equal(estado, 200)
    assert.deepEqual(leidos(), { ...ANTES, 3: true })
  })

  test('acepta los ids como texto y, sin mensajes que marcar, no cambia nada', async () => {
    const antes = copia()
    const { estado } = await pedir('PUT', '/mensajes/marcar-leido', {
      token: 'token-ana', cuerpo: { id_propiedad: '12', id_propietario: '1', id_inquilino: '1' }
    })
    assert.equal(estado, 200)
    assert.deepEqual(tablas, antes)
  })

  for (const [caso, cuerpo] of [
    ['sin cuerpo', {}],
    ['con un id de texto', { ...CONVERSACION, id_propiedad: 'abc' }],
    ['con un id cero', { ...CONVERSACION, id_inquilino: 0 }],
    ['sin id_propietario', { id_propiedad: 10, id_inquilino: 1 }]
  ]) {
    test(`${caso} responde 400 sin tocar mensajes`, async () => {
      const antes = copia()
      const { estado, datos } = await pedir('PUT', '/mensajes/marcar-leido', { token: 'token-ana', cuerpo })
      assert.equal(estado, 400)
      assert.deepEqual(datos, { error: 'Los datos de la conversación no son válidos' })
      assert.ok(soloPerfiles())
      assert.deepEqual(tablas, antes)
    })
  }

  for (const [caso, token, cuerpo] of [
    ['Ana en la conversación de Beto', 'token-ana', { id_propiedad: 20, id_propietario: 2, id_inquilino: 2 }],
    ['el dueño en una conversación del otro', 'token-dueno', { id_propiedad: 20, id_propietario: 2, id_inquilino: 1 }],
    ['Ana con el id de otro inquilino', 'token-ana', { ...CONVERSACION, id_inquilino: 3 }]
  ]) {
    test(`${caso} responde el mismo 404 sin tocar mensajes`, async () => {
      const antes = copia()
      const { estado, datos } = await pedir('PUT', '/mensajes/marcar-leido', { token, cuerpo })
      assert.equal(estado, 404)
      assert.deepEqual(datos, NO_ENCONTRADA)
      assert.ok(soloPerfiles())
      assert.deepEqual(tablas, antes)
    })
  }

  test('si falla la base responde 500 sin marcar nada', async () => {
    tablaCaida = 'mensajes'
    const antes = copia()
    const { estado, datos } = await pedir('PUT', '/mensajes/marcar-leido', { token: 'token-ana', cuerpo: CONVERSACION })
    assert.equal(estado, 500)
    assert.equal(datos.error, 'fallo de la base')
    assert.deepEqual(tablas, antes)
  })
})
