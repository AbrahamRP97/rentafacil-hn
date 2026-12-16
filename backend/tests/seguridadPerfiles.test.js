// Monta las rutas reales con Supabase simulado: no lee .env ni sale a la red.
import { test, describe, before, after, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'

const USUARIOS = {
  'token-nueva': { id: 'auth-nueva', email: 'nueva@prueba.hn', user_metadata: { rol: 'inquilino' } },
  'token-anfitrion': { id: 'auth-anfitrion', email: 'anfitrion@prueba.hn', user_metadata: { rol: 'anfitrion' } },
  // Ana ya es inquilina y el dueño ya es propietario, pero sus metadatos dicen el otro rol
  'token-ana': { id: 'auth-ana', email: 'ana@prueba.hn', user_metadata: { rol: 'anfitrion' } },
  'token-dueno': { id: 'auth-dueno', email: 'dueno@prueba.hn', user_metadata: { rol: 'inquilino' } },
  'token-admin': { id: 'auth-admin', email: 'admin@prueba.hn', app_metadata: { es_admin: true } }
}
const UNICOS = {
  inquilinos: { dni: 'uk_inquilino_dni', email: 'uk_inquilino_email', auth_user_id: 'inquilinos_auth_user_id_key' },
  propietarios: { dni: 'uk_propietario_dni', email: 'uk_propietario_email', auth_user_id: 'propietarios_auth_user_id_key' }
}

let tablas
let escrituras
let tablaCaida
let antesDeInsertar

function reiniciar() {
  tablas = {
    inquilinos: [{ id_inquilino: 1, auth_user_id: 'auth-ana', email: 'ana@prueba.hn', dni: '111' }],
    propietarios: [{ id_propietario: 1, auth_user_id: 'auth-dueno', email: 'dueno@prueba.hn', dni: '222' }],
    contratos: [{ id_contrato: 1, id_reserva: 100, estado: 'activo', monto_mensual: 5000, terminos_aceptados: true }],
    reservas: [{ id_reserva: 100, id_propiedad: 10, id_inquilino: 1, fecha_inicio: '2027-01-01', fecha_fin: '2027-02-01', estado: 'pendiente' }],
    propiedades: [{ id_propiedad: 10, id_propietario: 1, estado: 'reservado', archivada: false, created_at: '2026-01-01', titulo: 'Casa', descripcion: 'Antes' }]
  }
  escrituras = []
  tablaCaida = null
  antesDeInsertar = null
}

function consulta(tabla) {
  const filtros = []
  let accion = 'select'
  let valores
  let unica = false

  const ejecutar = () => {
    if (tabla === tablaCaida) return { data: null, error: { message: 'fallo de la base' } }
    if (accion !== 'select') escrituras.push({ tabla, accion, valores })

    if (accion === 'insert') {
      antesDeInsertar?.()
      const fila = valores[0]
      for (const [campo, restriccion] of Object.entries(UNICOS[tabla] ?? {})) {
        if (tablas[tabla].some(f => f[campo] === fila[campo])) {
          return { data: null, error: { code: '23505', message: `duplicate key value violates unique constraint "${restriccion}"` } }
        }
      }
      tablas[tabla].push(fila)
      return { data: [fila], error: null }
    }

    const filas = tablas[tabla].filter(f => filtros.every(filtro => filtro(f)))
    if (accion === 'update') filas.forEach(f => Object.assign(f, valores))
    if (accion === 'delete') tablas[tabla] = tablas[tabla].filter(f => !filas.includes(f))
    return { data: unica ? filas[0] ?? null : filas, error: null }
  }

  const q = {
    select() { return q },
    insert(v) { accion = 'insert'; valores = v; return q },
    update(v) { accion = 'update'; valores = v; return q },
    delete() { accion = 'delete'; return q },
    eq(campo, valor) { filtros.push(f => String(f[campo]) === String(valor)); return q },
    maybeSingle() { unica = true; return q },
    then(resolver, rechazar) { return Promise.resolve().then(ejecutar).then(resolver, rechazar) }
  }
  return q
}

mock.module('../src/db.js', {
  defaultExport: {
    auth: {
      getUser: async (token) => {
        const user = USUARIOS[token]
        return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'token inválido' } }
      }
    },
    from: consulta
  }
})

const { default: perfilRouter } = await import('../src/routes/perfil.js')
const { default: inquilinosRouter } = await import('../src/routes/inquilinos.js')
const { default: propietariosRouter } = await import('../src/routes/propietarios.js')
const { default: contratosRouter } = await import('../src/routes/contratos.js')
const { default: reservasRouter } = await import('../src/routes/reservas.js')
const { default: propiedadesRouter } = await import('../src/routes/propiedades.js')

let servidor
let base

before(async () => {
  const app = express()
  app.use(express.json())
  app.use('/perfil', perfilRouter)
  app.use('/inquilinos', inquilinosRouter)
  app.use('/propietarios', propietariosRouter)
  app.use('/contratos', contratosRouter)
  app.use('/reservas', reservasRouter)
  app.use('/propiedades', propiedadesRouter)
  await new Promise(listo => { servidor = app.listen(0, '127.0.0.1', listo) })
  base = `http://127.0.0.1:${servidor.address().port}`
})

after(() => {
  servidor.close()
  servidor.closeAllConnections()
})

beforeEach(reiniciar)

async function pedir(metodo, ruta, { token, cuerpo = {} } = {}) {
  const res = await fetch(base + ruta, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: metodo === 'GET' ? undefined : JSON.stringify(cuerpo)
  })
  // Las rutas que no existen responden con el HTML de Express
  const esJson = res.headers.get('content-type')?.includes('json')
  return { estado: res.status, datos: esJson ? await res.json() : await res.text() }
}

// El usuario ve un mensaje claro y el detalle técnico queda solo en el registro del servidor
function comprobarBaseCaida({ estado, datos }, registro) {
  assert.equal(estado, 500)
  assert.match(datos.error, /No se pudo consultar tu perfil/)
  assert.doesNotMatch(datos.error, /fallo de la base/)
  assert.match(registro.mock.calls[0].arguments.join(' '), /fallo de la base/)
  assert.equal(escrituras.length, 0)
}

describe('POST /perfil', () => {
  const DATOS = { nombre: ' Eva ', apellido: 'Paz', telefono: '9999-9999', dni: ' 333 ' }
  const crear = (token, cambios) => pedir('POST', '/perfil', { token, cuerpo: { ...DATOS, ...cambios } })

  test('responde 401 sin token o con uno inválido', async () => {
    assert.equal((await crear()).estado, 401)
    assert.equal((await crear('token-falso')).estado, 401)
    assert.equal(escrituras.length, 0)
  })

  test('toma el usuario y el correo del token y el rol de la cuenta, e ignora los del cuerpo', async () => {
    const { estado, datos } = await crear('token-nueva', {
      auth_user_id: 'auth-ana', email: 'otro@prueba.hn', rol: 'anfitrion', id_inquilino: 1
    })
    assert.equal(estado, 201)
    assert.equal(datos.rol, 'inquilino')
    assert.deepEqual(escrituras, [{
      tabla: 'inquilinos',
      accion: 'insert',
      valores: [{
        nombre: 'Eva', apellido: 'Paz', telefono: '9999-9999', dni: '333',
        email: 'nueva@prueba.hn', auth_user_id: 'auth-nueva'
      }]
    }])
  })

  test('crea al anfitrión en propietarios', async () => {
    const { estado, datos } = await crear('token-anfitrion')
    assert.equal(estado, 201)
    assert.equal(datos.rol, 'anfitrion')
    assert.deepEqual(escrituras.map(e => e.tabla), ['propietarios'])
  })

  for (const [token, rol] of [['token-ana', 'inquilino'], ['token-dueno', 'anfitrion']]) {
    test(`si ya tiene perfil de ${rol} devuelve ese, aunque sus metadatos digan otro rol`, async () => {
      const { estado, datos } = await crear(token)
      assert.equal(estado, 200)
      assert.equal(datos.rol, rol)
      assert.equal(escrituras.length, 0)
    })
  }

  test('repetir la petición no crea otro perfil', async () => {
    assert.equal((await crear('token-nueva')).estado, 201)
    assert.equal((await crear('token-nueva')).estado, 200)
    assert.equal(escrituras.length, 1)
  })

  test('si otra petición simultánea lo creó primero, devuelve ese perfil', async () => {
    antesDeInsertar = () => {
      tablas.inquilinos.push({ id_inquilino: 7, auth_user_id: 'auth-nueva', email: 'nueva@prueba.hn', dni: '333' })
    }
    const { estado, datos } = await crear('token-nueva')
    assert.equal(estado, 200)
    assert.equal(datos.perfil.id_inquilino, 7)
  })

  for (const tabla of ['propietarios', 'inquilinos']) {
    test(`si falla la consulta de ${tabla} responde 500 y no crea nada`, async (t) => {
      const registro = t.mock.method(console, 'error', () => {})
      tablaCaida = tabla
      comprobarBaseCaida(await crear('token-nueva'), registro)
    })
  }

  for (const [caso, cambios] of [
    ['nombre vacío', { nombre: ' ' }],
    ['sin apellido', { apellido: undefined }],
    ['DNI vacío', { dni: '' }],
    ['DNI de 21 caracteres', { dni: '1'.repeat(21) }],
    ['teléfono inválido', { telefono: 'abc' }]
  ]) {
    test(`responde 400 con ${caso}`, async () => {
      assert.equal((await crear('token-nueva', cambios)).estado, 400)
      assert.equal(escrituras.length, 0)
    })
  }

  for (const [caso, telefono] of [['sin teléfono', undefined], ['con teléfono vacío', ''], ['con solo espacios', '  ']]) {
    test(`${caso} crea el perfil y guarda null`, async () => {
      assert.equal((await crear('token-nueva', { telefono })).estado, 201)
      assert.equal(escrituras[0].valores[0].telefono, null)
    })
  }

  for (const [token, dni] of [['token-nueva', '111'], ['token-anfitrion', '222']]) {
    test(`responde 409 si el DNI ya está registrado (${token})`, async () => {
      const { estado, datos } = await crear(token, { dni })
      assert.equal(estado, 409)
      assert.match(datos.error, /DNI/)
    })
  }

  test('responde 409 si el correo está en otro perfil, sin culpar al DNI', async () => {
    tablas.inquilinos.push({ id_inquilino: 9, auth_user_id: null, email: 'nueva@prueba.hn', dni: '999' })
    const { estado, datos } = await crear('token-nueva')
    assert.equal(estado, 409)
    assert.match(datos.error, /correo/)
  })
})

describe('GET y PUT /perfil', () => {
  for (const metodo of ['GET', 'PUT']) {
    test(`${metodo} responde 404 solo si la cuenta no tiene perfil`, async () => {
      assert.equal((await pedir(metodo, '/perfil', { token: 'token-nueva' })).estado, 404)
    })
  }

  test('GET devuelve el perfil propio', async () => {
    const { estado, datos } = await pedir('GET', '/perfil', { token: 'token-ana' })
    assert.equal(estado, 200)
    assert.equal(datos.perfil.id_inquilino, 1)
  })

  test('PUT con el teléfono vacío guarda null', async () => {
    const { estado } = await pedir('PUT', '/perfil', { token: 'token-ana', cuerpo: { telefono: '' } })
    assert.equal(estado, 200)
    assert.deepEqual(escrituras[0].valores, { telefono: null })
  })
})

describe('base caída', () => {
  for (const [metodo, ruta] of [['GET', '/perfil'], ['PUT', '/perfil'], ['POST', '/perfil/foto'], ['DELETE', '/perfil/foto']]) {
    test(`${metodo} ${ruta} responde 500, no un 404 falso`, async (t) => {
      const registro = t.mock.method(console, 'error', () => {})
      tablaCaida = 'inquilinos'
      comprobarBaseCaida(await pedir(metodo, ruta, { token: 'token-ana' }), registro)
    })
  }
})

describe('inquilinos y propietarios', () => {
  for (const tabla of ['inquilinos', 'propietarios']) {
    test(`POST /${tabla} ya no existe, ni para el administrador`, async () => {
      for (const token of [undefined, 'token-nueva', 'token-admin']) {
        assert.equal((await pedir('POST', `/${tabla}`, { token, cuerpo: { auth_user_id: 'auth-nueva' } })).estado, 404)
      }
      assert.equal(escrituras.length, 0)
    })

    // La fila 1 de cada tabla es de Ana o del dueño: ni ellos pueden usar estas rutas
    for (const [metodo, accion] of [['PUT', 'update'], ['DELETE', 'delete']]) {
      test(`${metodo} /${tabla}/:id es solo para el administrador`, async () => {
        const cuerpo = { auth_user_id: 'auth-nueva' }
        const antes = structuredClone(tablas)
        for (const [token, esperado] of [[undefined, 401], ['token-falso', 401], ['token-ana', 403], ['token-dueno', 403]]) {
          assert.equal((await pedir(metodo, `/${tabla}/1`, { token, cuerpo })).estado, esperado)
        }
        assert.equal(escrituras.length, 0)
        assert.deepEqual(tablas, antes)

        assert.equal((await pedir(metodo, `/${tabla}/1`, { token: 'token-admin', cuerpo })).estado, 200)
        assert.deepEqual(escrituras.map(e => [e.tabla, e.accion]), [[tabla, accion]])
      })
    }
  }
})

describe('contratos', () => {
  const FIRMA = { terminos_aceptados: true, fecha_aceptacion: '2026-12-15T10:00:00.000Z', nombre_firma: 'Ana Paz' }
  const actualizar = (cuerpo) => pedir('PUT', '/contratos/1', { cuerpo })

  test('PUT guarda los tres datos de la firma e ignora los demás campos', async () => {
    const { estado } = await actualizar({
      ...FIRMA, id_contrato: 9, id_reserva: 999, estado: 'cancelado', monto_mensual: 1, campo_nuevo: 'x'
    })
    assert.equal(estado, 200)
    assert.deepEqual(escrituras, [{ tabla: 'contratos', accion: 'update', valores: FIRMA }])
    assert.deepEqual(tablas.contratos, [{ id_contrato: 1, id_reserva: 100, estado: 'activo', monto_mensual: 5000, ...FIRMA }])
  })

  for (const [campo, valor] of Object.entries({ ...FIRMA, terminos_aceptados: false })) {
    test(`PUT guarda solo ${campo} (${valor}) sin tocar los otros dos`, async () => {
      assert.equal((await actualizar({ [campo]: valor })).estado, 200)
      assert.deepEqual(escrituras[0].valores, { [campo]: valor })
      assert.equal(tablas.contratos[0][campo], valor)
    })
  }

  for (const cuerpo of [{}, { id_reserva: 999, estado: 'cancelado' }]) {
    test(`PUT con ${JSON.stringify(cuerpo)} responde 400 y no escribe`, async () => {
      assert.equal((await actualizar(cuerpo)).estado, 400)
      assert.equal(escrituras.length, 0)
    })
  }

  for (const [metodo, ruta, accion, exito] of [['POST', '/contratos', 'insert', 201], ['DELETE', '/contratos/1', 'delete', 200]]) {
    test(`${metodo} ${ruta} es solo para el administrador`, async () => {
      for (const [token, esperado] of [[undefined, 401], ['token-falso', 401], ['token-ana', 403], ['token-dueno', 403]]) {
        assert.equal((await pedir(metodo, ruta, { token, cuerpo: { id_reserva: 100 } })).estado, esperado)
      }
      assert.equal(escrituras.length, 0)

      assert.equal((await pedir(metodo, ruta, { token: 'token-admin', cuerpo: { id_reserva: 100 } })).estado, exito)
      assert.deepEqual(escrituras.map(e => [e.tabla, e.accion]), [['contratos', accion]])
    })
  }
})

describe('reservas', () => {
  const actualizar = (cuerpo, id = 100) => pedir('PUT', `/reservas/${id}`, { cuerpo })

  test('PUT rechaza una reserva pendiente e ignora los demás campos', async () => {
    const original = { ...tablas.reservas[0] }
    const { estado, datos } = await actualizar({
      estado: 'rechazada', id_reserva: 9, id_inquilino: 2, id_propiedad: 20, fecha_inicio: '2030-01-01', fecha_fin: '2030-02-01'
    })
    assert.equal(estado, 200)
    assert.equal(datos.id_reserva, 100)
    assert.deepEqual(escrituras, [{ tabla: 'reservas', accion: 'update', valores: { estado: 'rechazada' } }])
    assert.deepEqual(tablas.reservas, [{ ...original, estado: 'rechazada' }])
  })

  for (const cuerpo of [{ estado: 'aprobada' }, { estado: 'cancelada' }, { estado: 'pendiente' }, {}, { id_inquilino: 2, id_propiedad: 20 }]) {
    test(`PUT con ${JSON.stringify(cuerpo)} responde 400 y no escribe`, async () => {
      assert.equal((await actualizar(cuerpo)).estado, 400)
      assert.equal(escrituras.length, 0)
    })
  }

  for (const estado of ['aprobada', 'rechazada', 'cancelada']) {
    test(`PUT responde 409 si la reserva ya está ${estado}, sin cambiarla`, async () => {
      tablas.reservas[0].estado = estado
      const antes = structuredClone(tablas.reservas)
      const respuesta = await actualizar({ estado: 'rechazada' })
      assert.equal(respuesta.estado, 409)
      assert.equal(respuesta.datos.error, 'Solo se puede rechazar una reserva pendiente')
      assert.deepEqual(tablas.reservas, antes)
    })
  }

  test('PUT responde 409 si la reserva no existe', async () => {
    const antes = structuredClone(tablas.reservas)
    assert.equal((await actualizar({ estado: 'rechazada' }, 999)).estado, 409)
    assert.deepEqual(tablas.reservas, antes)
  })

  test('DELETE es solo para el administrador', async () => {
    for (const [token, esperado] of [[undefined, 401], ['token-falso', 401], ['token-ana', 403], ['token-dueno', 403]]) {
      assert.equal((await pedir('DELETE', '/reservas/100', { token })).estado, esperado)
    }
    assert.equal(escrituras.length, 0)
    assert.equal(tablas.reservas.length, 1)

    assert.equal((await pedir('DELETE', '/reservas/100', { token: 'token-admin' })).estado, 200)
    assert.deepEqual(escrituras.map(e => [e.tabla, e.accion]), [['reservas', 'delete']])
  })
})

describe('propiedades', () => {
  // Los mismos campos que envía PanelAdmin.jsx al editar
  const EDICION = {
    id_ubicacion: 5, titulo: 'Casa nueva', descripcion: '', tipo: 'casa', precio_mensual: 12500.5, habitaciones: 3, banos: 2,
    metros_cuadrados: null, acepta_estadias_cortas: false, estancia_minima_noches: 2
  }
  const PROTEGIDOS = {
    id_propiedad: 99, id_propietario: 2, archivada: true, estado: 'disponible', created_at: '2020-01-01', campo_nuevo: 'x'
  }
  const actualizar = (cuerpo) => pedir('PUT', '/propiedades/10', { cuerpo })

  test('PUT guarda completo lo que envía el panel, incluidos false, null y texto vacío', async () => {
    const original = { ...tablas.propiedades[0] }
    assert.equal((await actualizar(EDICION)).estado, 200)
    assert.deepEqual(escrituras, [{ tabla: 'propiedades', accion: 'update', valores: EDICION }])
    assert.deepEqual(tablas.propiedades, [{ ...original, ...EDICION }])
  })

  test('PUT ignora los campos protegidos', async () => {
    assert.equal((await actualizar({ ...EDICION, ...PROTEGIDOS })).estado, 200)
    assert.deepEqual(escrituras[0].valores, EDICION)
  })

  test('PUT no toca los campos que no se envían', async () => {
    assert.equal((await actualizar({ titulo: 'Otro' })).estado, 200)
    assert.deepEqual(escrituras[0].valores, { titulo: 'Otro' })
  })

  for (const [caso, cuerpo] of [['un cuerpo vacío', {}], ['solo campos protegidos', PROTEGIDOS]]) {
    test(`PUT con ${caso} responde 400 y no escribe`, async () => {
      assert.equal((await actualizar(cuerpo)).estado, 400)
      assert.equal(escrituras.length, 0)
    })
  }
})

// Express 4 entrega {} si no llega cuerpo; Express 5 entregaría undefined
describe('peticiones sin cuerpo', () => {
  for (const [metodo, ruta, token] of [
    ['PUT', '/reservas/100'],
    ['PUT', '/propiedades/10'],
    ['PUT', '/contratos/1'],
    ['POST', '/perfil', 'token-nueva'],
    ['PUT', '/perfil', 'token-ana']
  ]) {
    test(`${metodo} ${ruta} responde 400 y no escribe`, async () => {
      const res = await fetch(base + ruta, { method: metodo, headers: token ? { Authorization: `Bearer ${token}` } : {} })
      assert.equal(res.status, 400)
      assert.equal(escrituras.length, 0)
    })
  }
})
