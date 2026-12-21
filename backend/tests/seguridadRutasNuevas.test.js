// Rutas nuevas para el frontend: la ocupación de una propiedad y el documento del contrato.
// Monta las rutas reales con Supabase simulado; no lee .env ni sale a la red.
import { test, describe, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { simularBase, simularTablas, montarServidor } from './soporte/baseSimulada.js'
import { fechaHonduras } from '../src/utils/fechas.js'

const USUARIOS = {
  'token-ana': { id: 'auth-ana', email: 'ana@prueba.hn' }
}

// Con proyectarColumnas solo sale lo que la ruta pide: así se comprueba que no viajan datos personales
const { bd, consulta, storage } = simularTablas({
  llaves: {
    propietarios: 'id_propietario', inquilinos: 'id_inquilino', propiedades: 'id_propiedad', reservas: 'id_reserva'
  },
  proyectarColumnas: true
})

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

const persona = (nombre, apellido, auth) => ({
  nombre, apellido, auth_user_id: auth, email: `${auth}@prueba.hn`, dni: `0801-${auth}`, telefono: '9999-0000',
  foto_url: `https://simulado/${auth}.png`, ciudad: 'Tegucigalpa', biografia: 'Texto'
})

const reserva = (id_reserva, id_propiedad, fecha_inicio, fecha_fin, estado) =>
  ({ id_reserva, id_propiedad, id_inquilino: 1, fecha_inicio, fecha_fin, estado, created_at: '2026-12-01T10:00:00.000Z' })

// La 10 tiene reservas de todos los estados y fechas, desordenadas a propósito. La 11 está archivada,
// la 12 no tiene reservas y la 20 es de otro dueño
function reiniciar() {
  tablas = {
    propietarios: [
      { id_propietario: 1, ...persona('Dora', 'Dueña', 'auth-dueno') },
      { id_propietario: 2, ...persona('Omar', 'Otro', 'auth-otro') }
    ],
    inquilinos: [
      { id_inquilino: 1, ...persona('Ana', 'Paz', 'auth-ana') }
    ],
    propiedades: [
      { id_propiedad: 10, id_propietario: 1, titulo: 'Casa Centro', archivada: false },
      { id_propiedad: 11, id_propietario: 1, titulo: 'Casa Vieja', archivada: true },
      { id_propiedad: 12, id_propietario: 1, titulo: 'Casa Nueva', archivada: false },
      { id_propiedad: 20, id_propietario: 2, titulo: 'Apartamento Sur', archivada: false }
    ],
    reservas: [
      reserva(101, 10, '2099-03-01', '2099-03-05', 'pendiente'),
      reserva(102, 10, '2099-01-01', '2099-01-10', 'aprobada'),
      reserva(103, 10, '2000-01-01', AYER, 'aprobada'),
      reserva(104, 10, '2000-01-01', HOY, 'aprobada'),
      reserva(105, 10, '2099-02-01', '2099-02-05', 'rechazada'),
      reserva(106, 10, '2099-02-10', '2099-02-12', 'cancelada'),
      reserva(107, 10, '2000-02-01', '2000-02-05', 'pendiente'),
      reserva(108, 20, '2099-01-01', '2099-01-05', 'aprobada'),
      reserva(109, 11, '2099-01-01', '2099-01-05', 'aprobada')
    ]
  }
  accesos = []
  Object.assign(bd, { tablas, accesos, subidas: [] })
  tablaCaida = null
}

bd.fallo = ({ tabla }) => (tabla === tablaCaida ? { message: 'fallo de la base' } : null)

simularBase({ usuarios: USUARIOS, from: consulta, storage })

const pedir = montarServidor({ '/propiedades': (await import('../src/routes/propiedades.js')).default })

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

describe('diaAnterior (soporte de las pruebas)', () => {
  test('cruza el cambio de mes, de año y el 29 de febrero', () => {
    assert.equal(diaAnterior('2027-03-01'), '2027-02-28')
    assert.equal(diaAnterior('2028-03-01'), '2028-02-29')
    assert.equal(diaAnterior('2027-01-01'), '2026-12-31')
    assert.equal(diaAnterior('2027-06-15'), '2027-06-14')
  })
})
