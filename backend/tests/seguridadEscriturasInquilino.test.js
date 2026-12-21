// Escrituras del inquilino y de las dos partes del contrato: reservar, firmar, cancelar y calificar.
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

const { bd, consulta, storage } = simularTablas({
  llaves: {
    propietarios: 'id_propietario', inquilinos: 'id_inquilino', propiedades: 'id_propiedad',
    reservas: 'id_reserva', contratos: 'id_contrato', calificaciones: 'id_calificacion'
  }
})

let tablas
let accesos
let rpcs
let tablaCaida
// Error que devuelve la función simulada; null si responde bien
let errorRpc
let errorInsert
// Hace fallar solo la consulta de cruces de POST /reservas, la única de reservas que usa lte
let falloEnCruces

// Ana (inquilina 1) alquila la propiedad 10 del dueño (propietario 1); Beto (inquilino 2), la 20 del otro.
// Contratos: 1 activo sin firmar, 2 activo ajeno, 3 cancelado, 4 cancelado ajeno, 5 finalizado
function reiniciar() {
  tablas = {
    propietarios: [
      { id_propietario: 1, auth_user_id: 'auth-dueno' },
      { id_propietario: 2, auth_user_id: 'auth-otro' }
    ],
    inquilinos: [
      { id_inquilino: 1, auth_user_id: 'auth-ana' },
      { id_inquilino: 2, auth_user_id: 'auth-beto' }
    ],
    propiedades: [
      { id_propiedad: 10, id_propietario: 1, archivada: false },
      { id_propiedad: 11, id_propietario: 1, archivada: true },
      { id_propiedad: 20, id_propietario: 2, archivada: false }
    ],
    reservas: [
      { id_reserva: 100, id_propiedad: 10, id_inquilino: 1, fecha_inicio: '2027-01-01', fecha_fin: '2027-01-10', estado: 'aprobada' },
      { id_reserva: 101, id_propiedad: 10, id_inquilino: 1, fecha_inicio: '2026-06-01', fecha_fin: '2026-06-10', estado: 'cancelada' },
      { id_reserva: 102, id_propiedad: 10, id_inquilino: 1, fecha_inicio: '2026-03-01', fecha_fin: '2026-03-10', estado: 'aprobada' },
      { id_reserva: 200, id_propiedad: 20, id_inquilino: 2, fecha_inicio: '2027-01-01', fecha_fin: '2027-01-10', estado: 'aprobada' },
      { id_reserva: 201, id_propiedad: 20, id_inquilino: 2, fecha_inicio: '2026-06-01', fecha_fin: '2026-06-10', estado: 'cancelada' }
    ],
    contratos: [
      { id_contrato: 1, id_reserva: 100, estado: 'activo', terminos_aceptados: false, nombre_firma: null, fecha_aceptacion: null },
      { id_contrato: 2, id_reserva: 200, estado: 'activo', terminos_aceptados: false, nombre_firma: null, fecha_aceptacion: null },
      { id_contrato: 3, id_reserva: 101, estado: 'cancelado', terminos_aceptados: false, nombre_firma: null, fecha_aceptacion: null },
      { id_contrato: 4, id_reserva: 201, estado: 'cancelado', terminos_aceptados: true, nombre_firma: 'Beto', fecha_aceptacion: '2026-05-01T00:00:00.000Z' },
      { id_contrato: 5, id_reserva: 102, estado: 'finalizado', terminos_aceptados: true, nombre_firma: 'Ana', fecha_aceptacion: '2026-02-01T00:00:00.000Z' }
    ],
    calificaciones: []
  }
  accesos = []
  Object.assign(bd, { tablas, accesos, subidas: [] })
  rpcs = []
  tablaCaida = null
  errorRpc = null
  errorInsert = null
  falloEnCruces = false
}

bd.fallo = ({ tabla, accion, operadores }) => {
  if (tabla === tablaCaida) return { message: 'fallo de la base' }
  if (falloEnCruces && tabla === 'reservas' && operadores.includes('lte')) return { message: 'fallo de la base' }
  return accion === 'insert' ? errorInsert : null
}

simularBase({
  usuarios: USUARIOS,
  from: consulta,
  storage,
  rpc: async (nombre, parametros) => {
    accesos.push({ tabla: `rpc:${nombre}`, accion: 'rpc' })
    rpcs.push({ nombre, parametros })
    if (errorRpc) return { data: null, error: errorRpc }
    return { data: [{ out_ok: true }], error: null }
  }
})

const rutas = {}
for (const nombre of ['reservas', 'contratos', 'transacciones', 'calificaciones']) {
  rutas[`/${nombre}`] = (await import(`../src/routes/${nombre}.js`)).default
}
const pedir = montarServidor(rutas)

beforeEach(reiniciar)

// Cualquier acceso que no sea una lectura de la base: escrituras y funciones
const efectos = () => accesos.filter(a => a.accion !== 'select')
const soloPerfiles = () => accesos.every(a => ['inquilinos', 'propietarios'].includes(a.tabla) && a.accion === 'select')

const RESERVA = { id_propiedad: 10, fecha_inicio: '2027-03-01', fecha_fin: '2027-03-05' }
const FIRMA = { terminos_aceptados: true, nombre_firma: 'Ana Paz' }

// Cada ruta del alcance: la petición correcta de Ana, quién no tiene el perfil que pide, y la misma
// petición sobre un recurso ajeno y sobre uno inexistente
const RUTAS = [
  {
    metodo: 'POST', ruta: '/reservas', cuerpo: RESERVA, exito: 201, sinPerfil: ['token-dueno', 'token-admin'],
    ajeno: { cuerpo: { ...RESERVA, id_propiedad: 11 } }, inexistente: { cuerpo: { ...RESERVA, id_propiedad: 999 } }
  },
  {
    metodo: 'PUT', ruta: '/contratos/1', cuerpo: FIRMA, exito: 200, sinPerfil: ['token-dueno', 'token-admin'],
    ajeno: { ruta: '/contratos/2' }, inexistente: { ruta: '/contratos/999' }
  },
  {
    metodo: 'POST', ruta: '/transacciones/cancelar-contrato', cuerpo: { id_contrato: 1 }, exito: 200, sinPerfil: ['token-admin'],
    ajeno: { cuerpo: { id_contrato: 2 } }, inexistente: { cuerpo: { id_contrato: 999 } }
  },
  {
    metodo: 'POST', ruta: '/calificaciones', cuerpo: { id_contrato: 3, puntuacion: 5 }, exito: 201, sinPerfil: ['token-admin'],
    ajeno: { cuerpo: { id_contrato: 4, puntuacion: 5 } }, inexistente: { cuerpo: { id_contrato: 999, puntuacion: 5 } }
  }
]

const enviar = ({ metodo, ruta, cuerpo }, token, cambio = {}) =>
  pedir(metodo, cambio.ruta ?? ruta, { token, cuerpo: cambio.cuerpo ?? cuerpo })

describe('cada escritura del inquilino o de las partes', () => {
  for (const r of RUTAS) {
    describe(`${r.metodo} ${r.ruta}`, () => {
      test('sin token o con token inválido: 401 sin tocar la base', async () => {
        for (const token of [undefined, 'token-falso']) {
          assert.equal((await enviar(r, token)).estado, 401)
        }
        assert.deepEqual(accesos, [])
      })

      test(`sin el perfil que pide (${r.sinPerfil.join(', ')}): 403 sin escribir`, async () => {
        const antes = structuredClone(tablas)
        for (const token of r.sinPerfil) {
          assert.equal((await enviar(r, token)).estado, 403)
        }
        assert.ok(soloPerfiles())
        assert.deepEqual(tablas, antes)
      })

      test('si falla la consulta del perfil: 500 con un mensaje claro y sin escribir', async () => {
        tablaCaida = 'inquilinos'
        const { estado, datos } = await enviar(r, 'token-ana')
        assert.equal(estado, 500)
        assert.equal(datos.error, 'No se pudo comprobar tu perfil. Intenta de nuevo.')
        assert.deepEqual(efectos(), [])
      })

      test('recurso ajeno o inexistente: el mismo 404 y sin escribir', async () => {
        const antes = structuredClone(tablas)
        const ajeno = await enviar(r, 'token-ana', r.ajeno)
        const inexistente = await enviar(r, 'token-ana', r.inexistente)
        assert.equal(ajeno.estado, 404)
        assert.deepEqual(ajeno, inexistente)
        assert.deepEqual(efectos(), [])
        assert.deepEqual(tablas, antes)
      })

      test(`Ana: ${r.exito}`, async () => {
        assert.equal((await enviar(r, 'token-ana')).estado, r.exito)
      })
    })
  }
})

describe('POST /reservas', () => {
  const reservar = (cuerpo) => pedir('POST', '/reservas', { token: 'token-ana', cuerpo })

  test('el inquilino sale de la sesión y el servidor fija el estado', async () => {
    const { estado, datos } = await reservar({ ...RESERVA, id_propiedad: '10', id_inquilino: 2, estado: 'aprobada', id_reserva: 1, campo_nuevo: 'x' })
    assert.equal(estado, 201)
    const esperada = { id_reserva: 900, ...RESERVA, id_inquilino: 1, estado: 'pendiente' }
    assert.deepEqual(datos, esperada)
    assert.deepEqual(tablas.reservas.at(-1), esperada)
  })

  test('comprueba las reglas de estancia con fn_calcular_precio antes de guardar', async () => {
    assert.equal((await reservar(RESERVA)).estado, 201)
    assert.deepEqual(rpcs, [{
      nombre: 'fn_calcular_precio',
      parametros: { p_id_propiedad: 10, p_fecha_inicio: '2027-03-01', p_fecha_fin: '2027-03-05' }
    }])
  })

  test('si fn_calcular_precio rechaza las fechas: 400 con su mensaje y sin guardar', async () => {
    errorRpc = { message: 'La estancia mínima de esta propiedad es de 7 noches' }
    const { estado, datos } = await reservar(RESERVA)
    assert.equal(estado, 400)
    assert.equal(datos.error, 'La estancia mínima de esta propiedad es de 7 noches')
    assert.ok(!accesos.some(a => a.accion === 'insert'))
  })

  for (const cambio of [
    { id_propiedad: undefined }, { id_propiedad: 0 }, { id_propiedad: 'abc' }, { id_propiedad: 1.5 },
    { fecha_inicio: undefined }, { fecha_inicio: '2027-3-1' }, { fecha_inicio: 20270301 }, { fecha_fin: '2027-02-30' },
    { fecha_fin: '2027-03-05T00:00:00Z' }, { fecha_fin: '2027-03-01' }, { fecha_fin: '2027-02-28' }
  ]) {
    test(`con ${JSON.stringify(cambio)} responde 400 sin consultar la propiedad`, async () => {
      assert.equal((await reservar({ ...RESERVA, ...cambio })).estado, 400)
      assert.ok(soloPerfiles())
      assert.deepEqual(efectos(), [])
    })
  }

  test('si falla la consulta de la propiedad: 500 sin guardar', async () => {
    tablaCaida = 'propiedades'
    assert.equal((await reservar(RESERVA)).estado, 500)
    assert.deepEqual(efectos(), [])
  })
})

describe('POST /reservas: cruce con reservas aprobadas', () => {
  // RESERVA pide la propiedad 10 del 2027-03-01 al 2027-03-05
  const otraReserva = (cambios) => tablas.reservas.push({
    id_reserva: 300, id_propiedad: 10, id_inquilino: 2, fecha_inicio: '2027-03-03', fecha_fin: '2027-03-08', estado: 'aprobada', ...cambios
  })
  const reservar = () => pedir('POST', '/reservas', { token: 'token-ana', cuerpo: RESERVA })
  const insertos = () => accesos.filter(a => a.accion === 'insert')

  for (const [caso, fechas] of [
    ['se cruza con una aprobada', {}],
    ['la aprobada termina el día que empieza esta', { fecha_inicio: '2027-02-25', fecha_fin: '2027-03-01' }],
    ['la aprobada empieza el día que termina esta', { fecha_inicio: '2027-03-05', fecha_fin: '2027-03-12' }]
  ]) {
    test(`${caso}: 409 sin guardar, después de validar con fn_calcular_precio`, async () => {
      otraReserva(fechas)
      const antes = structuredClone(tablas)
      const { estado, datos } = await reservar()
      assert.equal(estado, 409)
      assert.equal(datos.error, 'Estas fechas se cruzan con una reserva ya aprobada de esta propiedad')
      assert.deepEqual(rpcs.map(r => r.nombre), ['fn_calcular_precio'])
      assert.deepEqual(insertos(), [])
      assert.deepEqual(tablas, antes)
    })
  }

  for (const estado of ['pendiente', 'rechazada', 'cancelada']) {
    test(`un cruce solo con una reserva ${estado} no bloquea`, async () => {
      otraReserva({ estado })
      assert.equal((await reservar()).estado, 201)
    })
  }

  test('una aprobada de otra propiedad con las mismas fechas no bloquea', async () => {
    otraReserva({ id_propiedad: 20, fecha_inicio: '2027-03-01', fecha_fin: '2027-03-05' })
    assert.equal((await reservar()).estado, 201)
  })

  test('sin cruce con la aprobada (días distintos) no bloquea', async () => {
    otraReserva({ fecha_inicio: '2027-03-06', fecha_fin: '2027-03-10' })
    assert.equal((await reservar()).estado, 201)
  })

  test('si falla la consulta de cruces: 500 sin guardar', async () => {
    falloEnCruces = true
    const { estado, datos } = await reservar()
    assert.equal(estado, 500)
    assert.equal(datos.error, 'fallo de la base')
    assert.deepEqual(rpcs.map(r => r.nombre), ['fn_calcular_precio'])
    assert.deepEqual(insertos(), [])
  })
})

describe('PUT /contratos/:id', () => {
  const firmar = (cuerpo, id = 1) => pedir('PUT', `/contratos/${id}`, { token: 'token-ana', cuerpo })
  const contrato = (id) => tablas.contratos.find(c => c.id_contrato === id)

  test('guarda la firma con la fecha del servidor e ignora los demás campos', async () => {
    const desde = new Date().toISOString()
    const { estado } = await firmar({
      ...FIRMA, nombre_firma: '  Ana Paz  ', fecha_aceptacion: '2020-01-01T00:00:00.000Z', estado: 'cancelado', id_reserva: 200
    })
    assert.equal(estado, 200)
    const { fecha_aceptacion, ...resto } = contrato(1)
    assert.deepEqual(resto, { id_contrato: 1, id_reserva: 100, estado: 'activo', terminos_aceptados: true, nombre_firma: 'Ana Paz' })
    assert.ok(fecha_aceptacion >= desde && fecha_aceptacion <= new Date().toISOString())
  })

  test('acepta un nombre de 200 caracteres', async () => {
    assert.equal((await firmar({ ...FIRMA, nombre_firma: 'a'.repeat(200) })).estado, 200)
  })

  for (const cambio of [
    { terminos_aceptados: false }, { terminos_aceptados: 'true' }, { terminos_aceptados: undefined },
    { nombre_firma: undefined }, { nombre_firma: '   ' }, { nombre_firma: 'a'.repeat(201) }, { nombre_firma: 123 }
  ]) {
    test(`con ${JSON.stringify(cambio).slice(0, 60)} responde 400 sin consultar el contrato`, async () => {
      assert.equal((await firmar({ ...FIRMA, ...cambio })).estado, 400)
      assert.ok(soloPerfiles())
    })
  }

  test('un contrato ya firmado responde 409 y no cambia', async () => {
    Object.assign(contrato(1), { terminos_aceptados: true, nombre_firma: 'Ana', fecha_aceptacion: '2026-12-01T00:00:00.000Z' })
    const antes = structuredClone(tablas)
    const { estado, datos } = await firmar(FIRMA)
    assert.equal(estado, 409)
    assert.equal(datos.error, 'Este contrato ya está firmado')
    assert.deepEqual(tablas, antes)
  })

  test('un contrato cancelado sin firmar responde 409 sin escribir', async () => {
    const { estado, datos } = await firmar(FIRMA, 3)
    assert.equal(estado, 409)
    assert.equal(datos.error, 'Solo se puede firmar un contrato activo')
    assert.deepEqual(efectos(), [])
  })

  test('sin cuerpo responde 400 y no escribe', async () => {
    assert.equal((await pedir('PUT', '/contratos/1', { token: 'token-ana' })).estado, 400)
    assert.deepEqual(efectos(), [])
  })
})

describe('POST /transacciones/cancelar-contrato', () => {
  const cancelar = (token, id_contrato) => pedir('POST', '/transacciones/cancelar-contrato', { token, cuerpo: { id_contrato } })

  for (const [quien, token] of [['la inquilina', 'token-ana'], ['el anfitrión', 'token-dueno']]) {
    test(`${quien} del contrato lo cancela`, async () => {
      assert.equal((await cancelar(token, '1')).estado, 200)
      assert.deepEqual(rpcs, [{ nombre: 'fn_cancelar_contrato', parametros: { p_id_contrato: 1 } }])
    })
  }

  test('el anfitrión de otra propiedad recibe 404 sin llamar a la función', async () => {
    assert.equal((await cancelar('token-otro', 1)).estado, 404)
    assert.deepEqual(rpcs, [])
  })

  test('un contrato ya cancelado responde 409 sin llamar a la función', async () => {
    const { estado, datos } = await cancelar('token-ana', 3)
    assert.equal(estado, 409)
    assert.equal(datos.error, 'Este contrato ya está cancelado')
    assert.deepEqual(rpcs, [])
  })

  test('sin id_contrato responde 400 sin consultar el contrato', async () => {
    assert.equal((await cancelar('token-ana')).estado, 400)
    assert.ok(soloPerfiles())
  })

  test('si la función falla: 400 con su mensaje', async () => {
    errorRpc = { message: 'El contrato 1 ya está cancelado' }
    const { estado, datos } = await cancelar('token-ana', 1)
    assert.equal(estado, 400)
    assert.equal(datos.error, 'El contrato 1 ya está cancelado')
  })
})

describe('POST /calificaciones', () => {
  const calificar = (token, cuerpo) => pedir('POST', '/calificaciones', { token, cuerpo })

  test('tipo_autor sale del papel en el contrato, no del cuerpo', async () => {
    const ana = await calificar('token-ana', { id_contrato: 3, puntuacion: 4, tipo_autor: 'propietario', comentario: '  Muy bien  ' })
    const dueno = await calificar('token-dueno', { id_contrato: 3, puntuacion: 2, tipo_autor: 'inquilino' })
    assert.equal(ana.estado, 201)
    assert.equal(dueno.estado, 201)
    assert.deepEqual(tablas.calificaciones.map(c => [c.id_contrato, c.tipo_autor, c.puntuacion, c.comentario]), [
      [3, 'inquilino', 4, 'Muy bien'],
      [3, 'propietario', 2, null]
    ])
  })

  test('un contrato finalizado también se puede calificar', async () => {
    assert.equal((await calificar('token-ana', { id_contrato: 5, puntuacion: 5 })).estado, 201)
  })

  test('un contrato activo responde 409 sin guardar', async () => {
    const { estado, datos } = await calificar('token-ana', { id_contrato: 1, puntuacion: 5 })
    assert.equal(estado, 409)
    assert.equal(datos.error, 'Solo se puede calificar un contrato terminado')
    assert.deepEqual(efectos(), [])
  })

  test('calificar dos veces el mismo contrato responde 409', async () => {
    assert.equal((await calificar('token-ana', { id_contrato: 3, puntuacion: 5 })).estado, 201)
    const { estado, datos } = await calificar('token-ana', { id_contrato: 3, puntuacion: 1 })
    assert.equal(estado, 409)
    assert.equal(datos.error, 'Ya calificaste este contrato')
    assert.equal(tablas.calificaciones.length, 1)
  })

  test('si la base rechaza el insert por uk_contrato_tipo_autor: 409', async () => {
    errorInsert = { code: '23505', message: 'duplicate key value violates unique constraint "uk_contrato_tipo_autor"' }
    const { estado, datos } = await calificar('token-ana', { id_contrato: 3, puntuacion: 5 })
    assert.equal(estado, 409)
    assert.equal(datos.error, 'Ya calificaste este contrato')
  })

  test('acepta 1,000 caracteres de comentario y guarda null si solo hay espacios', async () => {
    assert.equal((await calificar('token-ana', { id_contrato: 3, puntuacion: 5, comentario: ` ${'x'.repeat(1000)} ` })).estado, 201)
    assert.equal((await calificar('token-dueno', { id_contrato: 3, puntuacion: 5, comentario: '   ' })).estado, 201)
    assert.equal(tablas.calificaciones[0].comentario.length, 1000)
    assert.equal(tablas.calificaciones[1].comentario, null)
  })

  for (const cambio of [
    { puntuacion: 0 }, { puntuacion: 6 }, { puntuacion: 4.5 }, { puntuacion: '5' }, { puntuacion: undefined },
    { comentario: 123 }, { comentario: 'x'.repeat(1001) }
  ]) {
    test(`con ${JSON.stringify(cambio).slice(0, 60)} responde 400 sin consultar el contrato`, async () => {
      assert.equal((await calificar('token-ana', { id_contrato: 3, puntuacion: 5, ...cambio })).estado, 400)
      assert.ok(soloPerfiles())
    })
  }
})
