// Monta las rutas reales con Supabase y Stripe simulados: no lee .env ni sale a la red.
import { test, describe, before, after, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'

const USUARIOS = {
  'token-ana': { id: 'auth-ana' },
  'token-beto': { id: 'auth-beto' },
  'token-dueno': { id: 'auth-dueno' },
  'token-sin-perfil': { id: 'auth-nadie' },
  'token-admin': { id: 'auth-admin', app_metadata: { es_admin: true } }
}

let tablas
let consultas
let rpcs
let errorRpc
let sesiones
let sesionesCreadas
let consultasStripe

function reiniciar() {
  tablas = {
    inquilinos: [
      { id_inquilino: 1, auth_user_id: 'auth-ana' },
      { id_inquilino: 2, auth_user_id: 'auth-beto' }
    ],
    propietarios: [{ id_propietario: 1, auth_user_id: 'auth-dueno' }],
    propiedades: [
      { id_propiedad: 10, id_propietario: 1 },
      { id_propiedad: 20, id_propietario: 2 }
    ],
    reservas: [
      { id_reserva: 100, id_propiedad: 10, id_inquilino: 1 },
      { id_reserva: 200, id_propiedad: 20, id_inquilino: 2 },
      { id_reserva: 300, id_propiedad: 20, id_inquilino: 1 }
    ],
    contratos: [
      { id_contrato: 1, id_reserva: 100, estado: 'activo' },
      { id_contrato: 2, id_reserva: 200, estado: 'activo' },
      { id_contrato: 3, id_reserva: 300, estado: 'cancelado' }
    ],
    pagos: [
      { id_pago: 11, id_contrato: 1, monto: 500, metodo_pago: 'efectivo', referencia: null },
      { id_pago: 22, id_contrato: 2, monto: 700, metodo_pago: 'efectivo', referencia: null }
    ]
  }
  consultas = []
  rpcs = []
  errorRpc = null
  sesiones = {}
  sesionesCreadas = []
  consultasStripe = 0
}

// Agrega las relaciones anidadas que pide buscarContratoDelInquilino
function anidar(tabla, fila, columnas) {
  if (tabla !== 'contratos' || !columnas.includes('RESERVAS:reservas(')) return { ...fila }
  const reserva = tablas.reservas.find(r => r.id_reserva === fila.id_reserva)
  const inquilino = tablas.inquilinos.find(i => i.id_inquilino === reserva?.id_inquilino)
  return { ...fila, RESERVAS: { ...reserva, INQUILINOS: inquilino } }
}

function consulta(tabla) {
  const registro = { tabla, accion: 'select', columnas: '' }
  consultas.push(registro)
  const filtros = []
  let limite = Infinity
  let unica = null

  const ejecutar = () => {
    const filas = tablas[tabla]
      .filter(f => filtros.every(filtro => filtro(f)))
      .slice(0, limite)
      .map(f => anidar(tabla, f, registro.columnas))
    if (!unica) return { data: filas, error: null }
    if (filas.length === 0 && unica === 'single') return { data: null, error: { message: 'sin filas' } }
    return { data: filas[0] ?? null, error: null }
  }

  const q = {
    select(columnas = '*') { registro.columnas = columnas; return q },
    insert() { registro.accion = 'insert'; return q },
    update() { registro.accion = 'update'; return q },
    delete() { registro.accion = 'delete'; return q },
    eq(campo, valor) { filtros.push(f => String(f[campo]) === String(valor)); return q },
    in(campo, valores) { filtros.push(f => valores.includes(f[campo])); return q },
    limit(n) { limite = n; return q },
    single() { unica = 'single'; return q },
    maybeSingle() { unica = 'maybeSingle'; return q },
    then(resolver, rechazar) { return Promise.resolve().then(ejecutar).then(resolver, rechazar) }
  }
  return q
}

const supabaseFalso = {
  auth: {
    getUser: async (token) => {
      const user = USUARIOS[token]
      return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'token inválido' } }
    }
  },
  from: consulta,
  rpc: async (nombre, parametros) => {
    rpcs.push({ nombre, parametros })
    if (nombre === 'fn_calcular_comision') {
      return { data: [{ out_comision_inquilino: parametros.p_monto * 0.05 }], error: null }
    }
    if (errorRpc) return { data: null, error: { message: errorRpc } }
    tablas.pagos.push({
      id_pago: 900 + tablas.pagos.length,
      id_contrato: parametros.p_id_contrato,
      monto: parametros.p_monto,
      metodo_pago: parametros.p_metodo_pago,
      referencia: parametros.p_referencia
    })
    return { data: [{ out_id_contrato: parametros.p_id_contrato }], error: null }
  }
}

class StripeFalso {
  checkout = {
    sessions: {
      create: async (datos) => {
        sesionesCreadas.push(datos)
        return { url: 'https://stripe.prueba/sesion' }
      },
      retrieve: async (id) => {
        consultasStripe++
        if (!sesiones[id]) throw new Error('No such checkout.session')
        return { id, ...sesiones[id] }
      }
    }
  }
}

mock.module('../src/db.js', { defaultExport: supabaseFalso })
mock.module('stripe', { defaultExport: StripeFalso })

const { default: pagosRouter } = await import('../src/routes/pagos.js')
const { default: contratosRouter } = await import('../src/routes/contratos.js')
const { default: transaccionesRouter } = await import('../src/routes/transacciones.js')
const { default: pagosStripeRouter } = await import('../src/routes/pagosStripe.js')
const { fechaHonduras } = await import('../src/utils/fechas.js')

let servidor
let base

before(async () => {
  const app = express()
  app.use(express.json())
  app.use('/pagos', pagosRouter)
  app.use('/contratos', contratosRouter)
  app.use('/transacciones', transaccionesRouter)
  app.use('/pagos-stripe', pagosStripeRouter)
  await new Promise(listo => { servidor = app.listen(0, '127.0.0.1', listo) })
  base = `http://127.0.0.1:${servidor.address().port}`
})

after(() => {
  servidor.close()
  servidor.closeAllConnections()
})

beforeEach(reiniciar)

async function pedir(metodo, ruta, { token, cuerpo } = {}) {
  const res = await fetch(base + ruta, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: metodo === 'GET' ? undefined : JSON.stringify(cuerpo ?? {})
  })
  return { estado: res.status, datos: await res.json() }
}

const registros = () => rpcs.filter(r => r.nombre === 'fn_registrar_pago')

describe('sin sesión', () => {
  const rutas = [
    ['GET', '/pagos'],
    ['GET', '/pagos/11'],
    ['POST', '/pagos'],
    ['PUT', '/pagos/11'],
    ['DELETE', '/pagos/11'],
    ['POST', '/transacciones/registrar-pago', { id_contrato: 1, monto: 100, metodo_pago: 'efectivo' }],
    ['POST', '/pagos-stripe/crear-sesion', { id_contrato: 1, monto: 100 }],
    ['POST', '/pagos-stripe/verificar-sesion', { session_id: 'cs_1' }]
  ]

  for (const [metodo, ruta, cuerpo] of rutas) {
    for (const token of [undefined, 'token-falso']) {
      test(`${metodo} ${ruta} responde 401 ${token ? 'con token inválido' : 'sin token'}`, async () => {
        const { estado } = await pedir(metodo, ruta, { token, cuerpo })
        assert.equal(estado, 401)
        assert.equal(consultas.length, 0)
        assert.equal(rpcs.length, 0)
        assert.equal(sesionesCreadas.length + consultasStripe, 0)
      })
    }
  }
})

describe('GET /pagos', () => {
  const idsDe = async (token) => (await pedir('GET', '/pagos', { token })).datos.map(p => p.id_pago)

  test('el inquilino ve solo sus pagos', async () => {
    assert.deepEqual(await idsDe('token-ana'), [11])
    assert.deepEqual(await idsDe('token-beto'), [22])
  })

  test('el propietario ve solo los pagos de sus propiedades', async () => {
    assert.deepEqual(await idsDe('token-dueno'), [11])
  })

  test('un usuario sin perfil recibe una lista vacía', async () => {
    assert.deepEqual(await idsDe('token-sin-perfil'), [])
  })
})

describe('GET /pagos/:id', () => {
  test('devuelve un pago propio', async () => {
    const { estado, datos } = await pedir('GET', '/pagos/11', { token: 'token-ana' })
    assert.equal(estado, 200)
    assert.equal(datos.id_pago, 11)
  })

  test('un pago ajeno responde igual que uno inexistente', async () => {
    const ajeno = await pedir('GET', '/pagos/22', { token: 'token-ana' })
    const inexistente = await pedir('GET', '/pagos/999', { token: 'token-ana' })
    assert.equal(ajeno.estado, 404)
    assert.deepEqual(ajeno, inexistente)
  })
})

describe('escrituras de /pagos', () => {
  for (const [metodo, ruta, accion] of [['POST', '/pagos', 'insert'], ['PUT', '/pagos/11', 'update'], ['DELETE', '/pagos/11', 'delete']]) {
    test(`${metodo} responde 403 a un usuario normal y funciona para el administrador`, async () => {
      assert.equal((await pedir(metodo, ruta, { token: 'token-ana' })).estado, 403)
      assert.equal(consultas.length, 0)

      const { estado } = await pedir(metodo, ruta, { token: 'token-admin' })
      assert.ok(estado === 200 || estado === 201)
      assert.equal(consultas[0].accion, accion)
    })
  }
})

describe('GET /contratos/:id', () => {
  test('no pide los pagos del contrato', async () => {
    assert.equal((await pedir('GET', '/contratos/1')).estado, 200)
    assert.doesNotMatch(consultas[0].columnas, /pagos/i)
  })
})

describe('registrar-pago', () => {
  const registrar = (cambios, token = 'token-ana') => pedir('POST', '/transacciones/registrar-pago', {
    token,
    cuerpo: { id_contrato: 1, monto: 1000, metodo_pago: 'efectivo', ...cambios }
  })

  test('rechaza la tarjeta', async () => {
    assert.equal((await registrar({ metodo_pago: 'tarjeta' })).estado, 400)
    assert.equal(registros().length, 0)
  })

  test('responde 403 si el contrato es ajeno, no existe o el usuario es el propietario', async () => {
    assert.equal((await registrar({ id_contrato: 2 })).estado, 403)
    assert.equal((await registrar({ id_contrato: 999 })).estado, 403)
    assert.equal((await registrar({}, 'token-dueno')).estado, 403)
    assert.equal(registros().length, 0)
  })

  for (const metodo_pago of ['efectivo', 'transferencia']) {
    test(`registra ${metodo_pago} con la fecha de Honduras e ignora la enviada`, async () => {
      const esperada = fechaHonduras()
      const { estado } = await registrar({ metodo_pago, fecha_pago: '2020-01-01' })
      assert.equal(estado, 201)
      assert.equal(registros().length, 1)
      assert.equal(registros()[0].parametros.p_metodo_pago, metodo_pago)
      assert.equal(registros()[0].parametros.p_fecha_pago, esperada)
    })
  }
})

describe('crear-sesion', () => {
  const crear = (id_contrato) =>
    pedir('POST', '/pagos-stripe/crear-sesion', { token: 'token-ana', cuerpo: { id_contrato, monto: 1000 } })

  test('responde 403 con un contrato ajeno y no crea la sesión', async () => {
    assert.equal((await crear(2)).estado, 403)
    assert.equal(sesionesCreadas.length, 0)
  })

  test('responde 409 si el contrato no está activo', async () => {
    assert.equal((await crear(3)).estado, 409)
    assert.equal(sesionesCreadas.length, 0)
  })

  test('crea la sesión para el inquilino del contrato', async () => {
    const { estado, datos } = await crear(1)
    assert.equal(estado, 200)
    assert.equal(datos.url, 'https://stripe.prueba/sesion')
    assert.equal(sesionesCreadas[0].metadata.id_contrato, '1')
  })
})

describe('verificar-sesion', () => {
  const verificar = (token = 'token-ana') =>
    pedir('POST', '/pagos-stripe/verificar-sesion', { token, cuerpo: { session_id: 'cs_1', id_contrato: 2 } })

  beforeEach(() => {
    sesiones.cs_1 = { payment_status: 'paid', amount_total: 105000, metadata: { id_contrato: '1', monto_base: '1000' } }
  })

  test('registra el pago en lempiras una sola vez aunque se repita', async () => {
    for (let i = 0; i < 2; i++) {
      const { estado, datos } = await verificar()
      assert.equal(estado, 200)
      assert.deepEqual(datos, { confirmado: true, registrado: true })
    }
    assert.equal(registros().length, 1)
    assert.deepEqual(registros()[0].parametros, {
      p_id_contrato: 1,
      p_monto: 1000,
      p_metodo_pago: 'tarjeta',
      p_referencia: 'cs_1',
      p_fecha_pago: fechaHonduras()
    })
  })

  test('responde 403 si la sesión es de otro inquilino', async () => {
    assert.equal((await verificar('token-beto')).estado, 403)
    assert.equal(registros().length, 0)
  })

  test('responde 400 si Stripe no confirma el pago', async () => {
    sesiones.cs_1.payment_status = 'unpaid'
    assert.equal((await verificar()).estado, 400)
    assert.equal(registros().length, 0)
  })

  test('sin monto en lempiras responde 409 y no usa el monto en dólares', async () => {
    delete sesiones.cs_1.metadata.monto_base
    assert.equal((await verificar()).estado, 409)
    assert.equal(registros().length, 0)
  })

  test('registra el pago aunque el contrato se haya cancelado después de pagar', async () => {
    sesiones.cs_1.metadata.id_contrato = '3'
    assert.equal((await verificar()).estado, 200)
    assert.equal(registros().length, 1)
  })

  test('responde 500 si falla el registro, para poder reintentar', async () => {
    errorRpc = 'fallo de la base'
    assert.equal((await verificar()).estado, 500)
  })
})

describe('fechaHonduras', () => {
  test('cambia de día a medianoche de Honduras, no de UTC', () => {
    assert.equal(fechaHonduras(new Date('2026-12-13T05:59:59Z')), '2026-12-12')
    assert.equal(fechaHonduras(new Date('2026-12-13T06:00:00Z')), '2026-12-13')
    assert.equal(fechaHonduras(new Date('2027-01-01T03:00:00Z')), '2026-12-31')
  })
})
