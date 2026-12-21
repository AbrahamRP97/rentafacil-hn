// Rutas nuevas para el frontend: la ocupación de una propiedad y el documento del contrato.
// Monta las rutas reales con Supabase simulado; no lee .env ni sale a la red.
import { test, describe, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { simularBase, simularTablas, montarServidor } from './soporte/baseSimulada.js'
import { fechaHonduras } from '../src/utils/fechas.js'

const USUARIOS = {
  'token-ana': { id: 'auth-ana', email: 'ana@prueba.hn' },
  'token-beto': { id: 'auth-beto', email: 'beto@prueba.hn' },
  'token-dueno': { id: 'auth-dueno', email: 'dueno@prueba.hn' },
  'token-otro': { id: 'auth-otro', email: 'otro@prueba.hn' },
  'token-doble': { id: 'auth-doble', email: 'doble@prueba.hn' },
  'token-admin': { id: 'auth-admin', email: 'admin@prueba.hn', app_metadata: { es_admin: true } }
}

// Con proyectarColumnas solo sale lo que la ruta pide: así se comprueba que no viajan datos personales
const { bd, consulta, storage } = simularTablas({
  llaves: {
    propietarios: 'id_propietario', inquilinos: 'id_inquilino', propiedades: 'id_propiedad', reservas: 'id_reserva',
    contratos: 'id_contrato', ubicaciones: 'id_ubicacion'
  },
  proyectarColumnas: true
})

// GET /contratos/:id (la ruta vieja) usa single(), que simularTablas no tiene. Aquí solo se pide un
// contrato que existe, así que basta con maybeSingle()
const consultaConSingle = (tabla) => {
  const q = consulta(tabla)
  q.single = () => q.maybeSingle()
  return q
}

// El día anterior a una fecha AAAA-MM-DD, calculado sobre el texto: no depende de la zona horaria local
function diaAnterior(texto) {
  const [anio, mes, dia] = texto.split('-').map(Number)
  return new Date(Date.UTC(anio, mes - 1, dia - 1)).toISOString().slice(0, 10)
}

const HOY = fechaHonduras()
const AYER = diaAnterior(HOY)

let tablas
let accesos
let tablaCaida
// Con un número, el acceso a contratos con ese orden (1, 2...) falla; con borrarEnAcceso, en ese acceso
// el contrato 1 desaparece antes de leerse, como si se borrara entre las dos consultas
let falloEnAccesoContratos
let borrarEnAcceso
let accesosContratos

const persona = (nombre, apellido, auth) => ({
  nombre, apellido, auth_user_id: auth, email: `${auth}@prueba.hn`, dni: `0801-${auth}`, telefono: '9999-0000',
  foto_url: `https://simulado/${auth}.png`, ciudad: 'Tegucigalpa', biografia: 'Texto'
})

const reserva = (id_reserva, id_propiedad, fecha_inicio, fecha_fin, estado) =>
  ({ id_reserva, id_propiedad, id_inquilino: 1, fecha_inicio, fecha_fin, estado, created_at: '2026-12-01T10:00:00.000Z' })

const propiedad = (id_propiedad, id_propietario, id_ubicacion, titulo, archivada = false) => ({
  id_propiedad, id_propietario, id_ubicacion, titulo, archivada, descripcion: `Descripción de ${titulo}`, tipo: 'casa',
  habitaciones: 3, banos: 2, metros_cuadrados: 120, precio_mensual: 12000, estado: 'disponible', estancia_minima_noches: 1
})

const ubicacion = (id_ubicacion, direccion) => ({
  id_ubicacion, direccion, municipio: 'Distrito Central', departamento: 'Francisco Morazán',
  codigo_postal: '11101', latitud: 14.1, longitud: -87.2
})

const contrato = (id_contrato, id_reserva, estado) => ({
  id_contrato, id_reserva, estado, fecha_inicio: '2099-05-01', fecha_fin: '2099-05-10', monto_mensual: 12000,
  monto_total: 4000, deposito: 1000, instrucciones_checkin: 'Llave con el vigilante', terminos_aceptados: false,
  nombre_firma: null, fecha_aceptacion: null, created_at: '2026-12-01T10:00:00.000Z', updated_at: '2026-12-02T10:00:00.000Z'
})

// La 10 tiene reservas de todos los estados y fechas, desordenadas a propósito. La 11 está archivada,
// la 12 no tiene reservas y la 20 es de otro dueño. Las reservas 200 a 203 son de los contratos y
// están canceladas, así que no cambian la ocupación. La cuenta doble es la inquilina 3 y la propietaria 3
function reiniciar() {
  tablas = {
    propietarios: [
      { id_propietario: 1, ...persona('Dora', 'Dueña', 'auth-dueno') },
      { id_propietario: 2, ...persona('Omar', 'Otro', 'auth-otro') },
      { id_propietario: 3, ...persona('Dani', 'Doble', 'auth-doble') }
    ],
    inquilinos: [
      { id_inquilino: 1, ...persona('Ana', 'Paz', 'auth-ana') },
      { id_inquilino: 2, ...persona('Beto', 'Cruz', 'auth-beto') },
      { id_inquilino: 3, ...persona('Dani', 'Doble', 'auth-doble') }
    ],
    ubicaciones: [ubicacion(5, 'Colonia Palmira'), ubicacion(6, 'Colonia Kennedy')],
    propiedades: [
      propiedad(10, 1, 5, 'Casa Centro'),
      propiedad(11, 1, 5, 'Casa Vieja', true),
      propiedad(12, 1, 5, 'Casa Nueva'),
      propiedad(20, 2, 6, 'Apartamento Sur'),
      propiedad(30, 3, 6, 'Casa Doble')
    ],
    contratos: [contrato(1, 200, 'activo'), contrato(2, 201, 'activo'), contrato(3, 202, 'cancelado'), contrato(4, 203, 'activo')],
    reservas: [
      reserva(101, 10, '2099-03-01', '2099-03-05', 'pendiente'),
      reserva(102, 10, '2099-01-01', '2099-01-10', 'aprobada'),
      reserva(103, 10, '2000-01-01', AYER, 'aprobada'),
      reserva(104, 10, '2000-01-01', HOY, 'aprobada'),
      reserva(105, 10, '2099-02-01', '2099-02-05', 'rechazada'),
      reserva(106, 10, '2099-02-10', '2099-02-12', 'cancelada'),
      reserva(107, 10, '2000-02-01', '2000-02-05', 'pendiente'),
      reserva(108, 20, '2099-01-01', '2099-01-05', 'aprobada'),
      reserva(109, 11, '2099-01-01', '2099-01-05', 'aprobada'),
      reserva(200, 10, '2099-05-01', '2099-05-10', 'cancelada'),
      { ...reserva(201, 20, '2099-05-01', '2099-05-10', 'cancelada'), id_inquilino: 2 },
      reserva(202, 10, '2099-05-01', '2099-05-10', 'cancelada'),
      { ...reserva(203, 30, '2099-05-01', '2099-05-10', 'cancelada'), id_inquilino: 3 }
    ]
  }
  accesos = []
  Object.assign(bd, { tablas, accesos, subidas: [] })
  tablaCaida = null
  falloEnAccesoContratos = null
  borrarEnAcceso = null
  accesosContratos = 0
}

bd.fallo = ({ tabla }) => {
  if (tabla === 'contratos') {
    accesosContratos++
    if (accesosContratos === borrarEnAcceso) bd.tablas.contratos = bd.tablas.contratos.filter(c => c.id_contrato !== 1)
    if (accesosContratos === falloEnAccesoContratos) return { message: 'fallo de la base' }
  }
  return tabla === tablaCaida ? { message: 'fallo de la base' } : null
}

simularBase({ usuarios: USUARIOS, from: consultaConSingle, storage })

const pedir = montarServidor({
  '/propiedades': (await import('../src/routes/propiedades.js')).default,
  '/contratos': (await import('../src/routes/contratos.js')).default
})

beforeEach(reiniciar)

const DATOS_PERSONALES = /email|dni|telefono|auth_user_id|foto_url|ciudad|biografia|@prueba|0801-|id_inquilino/
const NO_ENCONTRADA = { error: 'Propiedad no encontrada' }

const OCUPACION_10 = [
  { fecha_inicio: '2000-01-01', fecha_fin: HOY, estado: 'aprobada' },
  { fecha_inicio: '2099-01-01', fecha_fin: '2099-01-10', estado: 'aprobada' },
  { fecha_inicio: '2099-03-01', fecha_fin: '2099-03-05', estado: 'pendiente' }
]

describe('GET /propiedades/:id/ocupacion', () => {
  test('sin sesión devuelve solo las reservas pendientes y aprobadas que no han terminado, ordenadas', async () => {
    const { estado, datos } = await pedir('GET', '/propiedades/10/ocupacion')
    assert.equal(estado, 200)
    assert.deepEqual(datos, OCUPACION_10)
  })

  test('la que terminó ayer no sale y la que termina hoy sí', async () => {
    const { datos } = await pedir('GET', '/propiedades/10/ocupacion')
    assert.ok(datos.some(r => r.fecha_fin === HOY))
    assert.ok(!datos.some(r => r.fecha_fin === AYER))
  })

  test('es la lista de ocupación, no la ficha de la propiedad', async () => {
    const { datos } = await pedir('GET', '/propiedades/10/ocupacion')
    assert.ok(Array.isArray(datos))
    assert.ok(datos.every(r => !('titulo' in r) && !('id_propiedad' in r)))
  })

  test('con sesión responde lo mismo y no consulta perfiles', async () => {
    const { estado, datos } = await pedir('GET', '/propiedades/10/ocupacion', { token: 'token-ana' })
    assert.equal(estado, 200)
    assert.deepEqual(datos, OCUPACION_10)
    assert.deepEqual(accesos.map(a => a.tabla), ['propiedades', 'reservas'])
  })

  test('no consulta inquilinos ni propietarios y no devuelve datos personales', async () => {
    const { datos } = await pedir('GET', '/propiedades/10/ocupacion')
    assert.deepEqual(accesos, [{ tabla: 'propiedades', accion: 'select' }, { tabla: 'reservas', accion: 'select' }])
    assert.doesNotMatch(JSON.stringify(datos), DATOS_PERSONALES)
    for (const elemento of datos) assert.deepEqual(Object.keys(elemento).sort(), ['estado', 'fecha_fin', 'fecha_inicio'])
  })

  test('no mezcla las reservas de otra propiedad', async () => {
    const { datos } = await pedir('GET', '/propiedades/20/ocupacion')
    assert.deepEqual(datos, [{ fecha_inicio: '2099-01-01', fecha_fin: '2099-01-05', estado: 'aprobada' }])
  })

  test('una propiedad sin reservas devuelve una lista vacía', async () => {
    const { estado, datos } = await pedir('GET', '/propiedades/12/ocupacion')
    assert.equal(estado, 200)
    assert.deepEqual(datos, [])
  })

  for (const [caso, id] of [['inexistente', '999'], ['archivada', '11']]) {
    test(`una propiedad ${caso} responde 404 sin consultar reservas`, async () => {
      const { estado, datos } = await pedir('GET', `/propiedades/${id}/ocupacion`)
      assert.equal(estado, 404)
      assert.deepEqual(datos, NO_ENCONTRADA)
      assert.ok(!accesos.some(a => a.tabla === 'reservas'))
    })
  }

  for (const id of ['abc', '0', '-1', '1.5']) {
    test(`el id «${id}» responde el mismo 404 sin consultar nada`, async () => {
      const { estado, datos } = await pedir('GET', `/propiedades/${id}/ocupacion`)
      assert.equal(estado, 404)
      assert.deepEqual(datos, NO_ENCONTRADA)
      assert.deepEqual(accesos, [])
    })
  }

  test('si falla la consulta de la propiedad responde 500 sin consultar reservas', async () => {
    tablaCaida = 'propiedades'
    const { estado, datos } = await pedir('GET', '/propiedades/10/ocupacion')
    assert.equal(estado, 500)
    assert.equal(datos.error, 'fallo de la base')
    assert.ok(!accesos.some(a => a.tabla === 'reservas'))
  })

  test('si falla la consulta de reservas responde 500', async () => {
    tablaCaida = 'reservas'
    const { estado, datos } = await pedir('GET', '/propiedades/10/ocupacion')
    assert.equal(estado, 500)
    assert.equal(datos.error, 'fallo de la base')
  })

  test('no cambia ninguna tabla', async () => {
    const antes = structuredClone(tablas)
    await pedir('GET', '/propiedades/10/ocupacion')
    assert.deepEqual(tablas, antes)
  })
})

const CONTRATO_NO_ENCONTRADO = { error: 'Contrato no encontrado' }
const soloPerfiles = () => accesos.every(a => ['inquilinos', 'propietarios'].includes(a.tabla) && a.accion === 'select')
const accesosA = (tabla) => accesos.filter(a => a.tabla === tabla).length

const datosDe = (nombre, apellido, auth) =>
  ({ nombre, apellido, dni: `0801-${auth}`, email: `${auth}@prueba.hn`, telefono: '9999-0000' })

const documento = (rol, cambiosContrato = {}) => ({
  rol,
  contrato: {
    id_contrato: 1, estado: 'activo', fecha_inicio: '2099-05-01', fecha_fin: '2099-05-10', monto_mensual: 12000,
    monto_total: 4000, deposito: 1000, instrucciones_checkin: 'Llave con el vigilante', terminos_aceptados: false,
    nombre_firma: null, fecha_aceptacion: null, created_at: '2026-12-01T10:00:00.000Z', ...cambiosContrato
  },
  propiedad: {
    titulo: 'Casa Centro', descripcion: 'Descripción de Casa Centro', tipo: 'casa', habitaciones: 3, banos: 2,
    metros_cuadrados: 120,
    ubicacion: { direccion: 'Colonia Palmira', municipio: 'Distrito Central', departamento: 'Francisco Morazán' }
  },
  propietario: datosDe('Dora', 'Dueña', 'auth-dueno'),
  inquilino: datosDe('Ana', 'Paz', 'auth-ana')
})

// Todas las claves de un objeto anidado
const claves = (valor) => (valor && typeof valor === 'object')
  ? Object.entries(valor).flatMap(([clave, hijo]) => [clave, ...claves(hijo)])
  : []

describe('GET /contratos/:id/documento: sesión y perfil', () => {
  for (const [caso, token] of [['sin token', undefined], ['con token inválido', 'token-falso']]) {
    test(`${caso} responde 401 y no consulta nada`, async () => {
      const { estado } = await pedir('GET', '/contratos/1/documento', { token })
      assert.equal(estado, 401)
      assert.deepEqual(accesos, [])
    })
  }

  test('una cuenta sin perfil responde 403 y solo consulta los perfiles', async () => {
    const { estado } = await pedir('GET', '/contratos/1/documento', { token: 'token-admin' })
    assert.equal(estado, 403)
    assert.ok(soloPerfiles())
  })
})

describe('GET /contratos/:id/documento', () => {
  test('la inquilina recibe el documento completo con rol inquilino', async () => {
    const { estado, datos } = await pedir('GET', '/contratos/1/documento', { token: 'token-ana' })
    assert.equal(estado, 200)
    assert.deepEqual(datos, documento('inquilino'))
  })

  test('la dueña recibe el mismo documento con rol propietario', async () => {
    const { estado, datos } = await pedir('GET', '/contratos/1/documento', { token: 'token-dueno' })
    assert.equal(estado, 200)
    assert.deepEqual(datos, documento('propietario'))
  })

  test('un contrato cancelado también se abre', async () => {
    const { estado, datos } = await pedir('GET', '/contratos/3/documento', { token: 'token-ana' })
    assert.equal(estado, 200)
    assert.deepEqual(datos, documento('inquilino', { id_contrato: 3, estado: 'cancelado' }))
  })

  test('una cuenta con los dos perfiles que es la inquilina recibe rol inquilino', async () => {
    const { estado, datos } = await pedir('GET', '/contratos/4/documento', { token: 'token-doble' })
    assert.equal(estado, 200)
    assert.equal(datos.rol, 'inquilino')
    assert.equal(datos.propiedad.titulo, 'Casa Doble')
  })

  test('no devuelve auth_user_id, fotos, ciudad, biografía, coordenadas ni ids internos', async () => {
    const { datos } = await pedir('GET', '/contratos/1/documento', { token: 'token-ana' })
    assert.deepEqual(Object.keys(datos.propietario).sort(), ['apellido', 'dni', 'email', 'nombre', 'telefono'])
    assert.deepEqual(Object.keys(datos.inquilino).sort(), ['apellido', 'dni', 'email', 'nombre', 'telefono'])
    assert.deepEqual(Object.keys(datos.propiedad.ubicacion).sort(), ['departamento', 'direccion', 'municipio'])
    const todas = claves(datos)
    for (const prohibida of ['auth_user_id', 'foto_url', 'ciudad', 'biografia', 'codigo_postal', 'latitud', 'longitud',
      'precio_mensual', 'updated_at', 'RESERVAS', 'PROPIEDADES', 'UBICACIONES', 'PROPIETARIOS', 'INQUILINOS']) {
      assert.ok(!todas.includes(prohibida), prohibida)
    }
    assert.deepEqual(todas.filter(clave => clave.startsWith('id_')), ['id_contrato'])
  })

  for (const [caso, token, id] of [
    ['la inquilina con un contrato ajeno', 'token-ana', '2'],
    ['la dueña con un contrato ajeno', 'token-dueno', '2'],
    ['otro inquilino con el contrato de Ana', 'token-beto', '1'],
    ['un contrato inexistente', 'token-ana', '999']
  ]) {
    test(`${caso} responde 404 sin llegar a la segunda consulta`, async () => {
      const { estado, datos } = await pedir('GET', `/contratos/${id}/documento`, { token })
      assert.equal(estado, 404)
      assert.deepEqual(datos, CONTRATO_NO_ENCONTRADO)
      assert.equal(accesosA('contratos'), 1)
    })
  }

  for (const id of ['abc', '0', '-1']) {
    test(`el id «${id}» responde el mismo 404 sin consultar contratos`, async () => {
      const { estado, datos } = await pedir('GET', `/contratos/${id}/documento`, { token: 'token-ana' })
      assert.equal(estado, 404)
      assert.deepEqual(datos, CONTRATO_NO_ENCONTRADO)
      assert.equal(accesosA('contratos'), 0)
    })
  }

  test('si el contrato se borra entre las dos consultas responde el mismo 404', async () => {
    borrarEnAcceso = 2
    const { estado, datos } = await pedir('GET', '/contratos/1/documento', { token: 'token-ana' })
    assert.equal(estado, 404)
    assert.deepEqual(datos, CONTRATO_NO_ENCONTRADO)
    assert.equal(accesosA('contratos'), 2)
  })

  for (const acceso of [1, 2]) {
    test(`si falla la consulta ${acceso} a contratos responde 500`, async () => {
      falloEnAccesoContratos = acceso
      const { estado, datos } = await pedir('GET', '/contratos/1/documento', { token: 'token-ana' })
      assert.equal(estado, 500)
      assert.equal(datos.error, 'fallo de la base')
      assert.equal(accesosA('contratos'), acceso)
    })
  }

  test('no cambia ninguna tabla', async () => {
    const antes = structuredClone(tablas)
    await pedir('GET', '/contratos/1/documento', { token: 'token-ana' })
    assert.deepEqual(tablas, antes)
  })
})

describe('enrutamiento de /contratos', () => {
  test('GET /contratos/1 sin token sigue dando 200 con la ruta anterior', async () => {
    const { estado, datos } = await pedir('GET', '/contratos/1')
    assert.equal(estado, 200)
    assert.equal(datos.id_contrato, 1)
  })

  test('GET /contratos/1/documento no cae en GET /:id: sin token da 401', async () => {
    assert.equal((await pedir('GET', '/contratos/1/documento')).estado, 401)
  })

  test('PUT /contratos/1/documento no existe y no consulta nada', async () => {
    const respuesta = await fetch(pedir.url('/contratos/1/documento'), {
      method: 'PUT', headers: { Authorization: 'Bearer token-ana' }
    })
    await respuesta.body?.cancel()
    assert.equal(respuesta.status, 404)
    assert.deepEqual(accesos, [])
  })
})

describe('diaAnterior (soporte de las pruebas)', () => {
  test('cruza el cambio de mes, de año y el 29 de febrero', () => {
    assert.equal(diaAnterior('2027-03-01'), '2027-02-28')
    assert.equal(diaAnterior('2028-03-01'), '2028-02-29')
    assert.equal(diaAnterior('2027-01-01'), '2026-12-31')
    assert.equal(diaAnterior('2027-06-15'), '2027-06-14')
  })
})
