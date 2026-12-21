// Escrituras del propietario: solo con sesión de anfitrión y sobre recursos propios. Monta las rutas
// reales con Supabase simulado; no lee .env ni sale a la red.
import { test, describe, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { simularBase, montarServidor } from './soporte/baseSimulada.js'

const USUARIOS = {
  'token-dueno': { id: 'auth-dueno', email: 'dueno@prueba.hn' },
  'token-otro': { id: 'auth-otro', email: 'otro@prueba.hn' },
  'token-ana': { id: 'auth-ana', email: 'ana@prueba.hn' },
  'token-admin': { id: 'auth-admin', email: 'admin@prueba.hn', app_metadata: { es_admin: true } }
}

let tablas
// Toda consulta a la base, a Storage o a una función, también las lecturas
let accesos
let subidas
let rpcs
let tablaCaida
// Hace fallar solo la consulta de cruces de aprobar-reserva, la única que usa neq
let falloEnCruces

// Ubicaciones: la 5 solo la usa el propietario 1, la 6 solo el 2, la 7 está libre y la 8 la
// comparten los dos (datos antiguos)
function reiniciar() {
  tablas = {
    propietarios: [
      { id_propietario: 1, auth_user_id: 'auth-dueno' },
      { id_propietario: 2, auth_user_id: 'auth-otro' }
    ],
    inquilinos: [{ id_inquilino: 1, auth_user_id: 'auth-ana' }],
    ubicaciones: [5, 6, 7, 8].map(id => ({ id_ubicacion: id, departamento: 'Cortés', municipio: 'San Pedro Sula', direccion: `Calle ${id}` })),
    propiedades: [
      { id_propiedad: 10, id_propietario: 1, id_ubicacion: 8, titulo: 'Casa', estado: 'disponible', archivada: false },
      { id_propiedad: 11, id_propietario: 1, id_ubicacion: 5, titulo: 'Apartamento', estado: 'disponible', archivada: false },
      { id_propiedad: 20, id_propietario: 2, id_ubicacion: 6, titulo: 'Ajena', estado: 'disponible', archivada: false },
      { id_propiedad: 21, id_propietario: 2, id_ubicacion: 8, titulo: 'Ajena vecina', estado: 'disponible', archivada: true }
    ],
    imagenes_propiedad: [
      { id_imagen: 50, id_propiedad: 10, url_imagen: 'https://simulado/a.jpg', es_portada: true },
      { id_imagen: 51, id_propiedad: 10, url_imagen: 'https://simulado/b.jpg', es_portada: false },
      { id_imagen: 60, id_propiedad: 20, url_imagen: 'https://simulado/c.jpg', es_portada: true }
    ],
    reservas: [
      { id_reserva: 100, id_propiedad: 10, id_inquilino: 1, fecha_inicio: '2027-01-01', fecha_fin: '2027-01-10', estado: 'pendiente' },
      { id_reserva: 200, id_propiedad: 20, id_inquilino: 1, fecha_inicio: '2027-01-01', fecha_fin: '2027-01-10', estado: 'pendiente' }
    ],
    contratos: []
  }
  accesos = []
  subidas = []
  rpcs = []
  tablaCaida = null
  falloEnCruces = false
}

// Llave que la base asigna al insertar en cada tabla
const LLAVES = { propiedades: 'id_propiedad', ubicaciones: 'id_ubicacion', imagenes_propiedad: 'id_imagen' }

function consulta(tabla) {
  const condiciones = []
  const estado = { accion: 'select', valores: null, unica: false, cuenta: false }

  const resolver = () => {
    accesos.push({ tabla, accion: estado.accion })
    if (tabla === tablaCaida || (falloEnCruces && estado.conNeq)) return { data: null, error: { message: 'fallo de la base' } }

    if (estado.accion === 'insert') {
      const filas = estado.valores.map((fila, i) => ({ [LLAVES[tabla]]: 900 + i, ...fila }))
      tablas[tabla].push(...filas)
      return { data: filas, error: null }
    }

    const elegidas = tablas[tabla].filter(fila => condiciones.every(cumple => cumple(fila)))
    if (estado.accion === 'update') elegidas.forEach(fila => Object.assign(fila, estado.valores))
    if (estado.accion === 'delete') tablas[tabla] = tablas[tabla].filter(fila => !elegidas.includes(fila))
    if (estado.cuenta) return { count: elegidas.length, error: null }
    return { data: estado.unica ? elegidas[0] ?? null : elegidas, error: null }
  }

  const q = {
    select(_columnas, opciones) { estado.cuenta = Boolean(opciones?.head); return q },
    insert(valores) { estado.accion = 'insert'; estado.valores = valores; return q },
    update(valores) { estado.accion = 'update'; estado.valores = valores; return q },
    delete() { estado.accion = 'delete'; return q },
    eq(campo, valor) { condiciones.push(fila => String(fila[campo]) === String(valor)); return q },
    neq(campo, valor) { estado.conNeq = true; condiciones.push(fila => String(fila[campo]) !== String(valor)); return q },
    // Fechas AAAA-MM-DD: comparar el texto equivale a comparar las fechas
    lte(campo, valor) { condiciones.push(fila => fila[campo] <= valor); return q },
    gte(campo, valor) { condiciones.push(fila => fila[campo] >= valor); return q },
    in(campo, lista) { condiciones.push(fila => lista.map(String).includes(String(fila[campo]))); return q },
    maybeSingle() { estado.unica = true; return q },
    then(siCumple, siFalla) { return Promise.resolve().then(resolver).then(siCumple, siFalla) }
  }
  return q
}

simularBase({
  usuarios: USUARIOS,
  from: consulta,
  storage: {
    from: (bucket) => ({
      upload: async (nombre, _contenido, opciones) => {
        accesos.push({ tabla: `storage:${bucket}`, accion: 'upload' })
        subidas.push({ nombre, opciones })
        return { error: null }
      },
      getPublicUrl: (nombre) => {
        accesos.push({ tabla: `storage:${bucket}`, accion: 'getPublicUrl' })
        return { data: { publicUrl: `https://simulado/${bucket}/${nombre}` } }
      },
      remove: async () => {
        accesos.push({ tabla: `storage:${bucket}`, accion: 'remove' })
        return { error: null }
      }
    })
  },
  rpc: async (nombre, parametros) => {
    accesos.push({ tabla: `rpc:${nombre}`, accion: 'rpc' })
    rpcs.push({ nombre, parametros })
    return { data: [{ out_id_reserva: parametros.p_id_reserva, out_estado: 'activo' }], error: null }
  }
})

const rutas = {}
for (const nombre of ['propiedades', 'ubicaciones', 'imagenes', 'reservas', 'transacciones']) {
  rutas[`/${nombre}`] = (await import(`../src/routes/${nombre}.js`)).default
}
const pedir = montarServidor(rutas)

beforeEach(reiniciar)

// Cualquier acceso que no sea una lectura de la base: escrituras, Storage y funciones
const efectos = () => accesos.filter(a => a.accion !== 'select')

const FIRMA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const IMAGENES = {
  png: Buffer.from([...FIRMA_PNG, 0, 0, 0, 0, 0, 0, 0, 0]),
  jpg: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]),
  webp: Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(4)])
}

// El mismo orden que PanelAdmin.jsx: primero el archivo y después los campos
function formulario({ id_propiedad = 10, es_portada = 'false', contenido = IMAGENES.png, nombre = 'foto.png', tipo = 'image/png' } = {}) {
  const datos = new FormData()
  datos.append('imagen', new Blob([contenido], { type: tipo }), nombre)
  if (id_propiedad !== null) datos.append('id_propiedad', String(id_propiedad))
  datos.append('es_portada', es_portada)
  return datos
}

const NUEVA = {
  titulo: 'Casa nueva', descripcion: 'Con patio', precio_mensual: 9000, habitaciones: 2, banos: 1, metros_cuadrados: 80,
  tipo: 'casa', acepta_estadias_cortas: true, estancia_minima_noches: 1, id_ubicacion: 7
}

// Cada ruta del alcance: la petición correcta del dueño y, si aplica, la misma sobre un recurso
// ajeno y sobre uno inexistente
const RUTAS = [
  {
    metodo: 'POST', ruta: '/propiedades', cuerpo: () => NUEVA, exito: 201,
    ajeno: { cuerpo: () => ({ ...NUEVA, id_ubicacion: 6 }) },
    inexistente: { cuerpo: () => ({ ...NUEVA, id_ubicacion: 999 }) }
  },
  {
    metodo: 'PUT', ruta: '/propiedades/10', cuerpo: () => ({ titulo: 'Otro' }), exito: 200,
    ajeno: { ruta: '/propiedades/20' }, inexistente: { ruta: '/propiedades/999' }
  },
  {
    metodo: 'POST', ruta: '/ubicaciones', exito: 201,
    cuerpo: () => ({ departamento: 'Cortés', municipio: 'Choloma', direccion: 'Calle 3', latitud: 15.6, longitud: -87.9 })
  },
  // Con el cuerpo vacío responde 400 antes de llamar a Nominatim: así la prueba no sale a la red
  { metodo: 'POST', ruta: '/ubicaciones/geocodificar', cuerpo: () => ({}), exito: 400 },
  {
    metodo: 'PUT', ruta: '/ubicaciones/5', cuerpo: () => ({ direccion: 'Calle nueva' }), exito: 200,
    ajeno: { ruta: '/ubicaciones/6' }, inexistente: { ruta: '/ubicaciones/999' }
  },
  {
    metodo: 'POST', ruta: '/imagenes/upload', cuerpo: () => formulario(), exito: 201,
    ajeno: { cuerpo: () => formulario({ id_propiedad: 20 }) },
    inexistente: { cuerpo: () => formulario({ id_propiedad: 999 }) }
  },
  {
    metodo: 'PUT', ruta: '/imagenes/51/portada', exito: 200,
    ajeno: { ruta: '/imagenes/60/portada' }, inexistente: { ruta: '/imagenes/999/portada' }
  },
  {
    metodo: 'DELETE', ruta: '/imagenes/51', exito: 200,
    ajeno: { ruta: '/imagenes/60' }, inexistente: { ruta: '/imagenes/999' }
  },
  {
    metodo: 'POST', ruta: '/transacciones/aprobar-reserva', cuerpo: () => ({ id_reserva: 100 }), exito: 200,
    ajeno: { cuerpo: () => ({ id_reserva: 200 }) }, inexistente: { cuerpo: () => ({ id_reserva: 999 }) }
  },
  {
    metodo: 'PUT', ruta: '/reservas/100', cuerpo: () => ({ estado: 'rechazada' }), exito: 200,
    ajeno: { ruta: '/reservas/200' }, inexistente: { ruta: '/reservas/999' }
  }
]

const enviar = ({ metodo, ruta, cuerpo }, token, cambio = {}) =>
  pedir(metodo, cambio.ruta ?? ruta, { token, cuerpo: (cambio.cuerpo ?? cuerpo)?.() })

describe('cada escritura del propietario', () => {
  for (const r of RUTAS) {
    describe(`${r.metodo} ${r.ruta}`, () => {
      test('sin token o con token inválido: 401 sin tocar la base', async () => {
        for (const token of [undefined, 'token-falso']) {
          assert.equal((await enviar(r, token)).estado, 401)
        }
        assert.deepEqual(accesos, [])
      })

      test('inquilina o administrador sin perfil de anfitrión: 403 sin escribir', async () => {
        const antes = structuredClone(tablas)
        for (const token of ['token-ana', 'token-admin']) {
          assert.equal((await enviar(r, token)).estado, 403)
        }
        assert.ok(accesos.every(a => a.tabla === 'propietarios' && a.accion === 'select'))
        assert.deepEqual(tablas, antes)
      })

      test('si falla la consulta del perfil: 500 con un mensaje claro y sin escribir', async () => {
        tablaCaida = 'propietarios'
        const { estado, datos } = await enviar(r, 'token-dueno')
        assert.equal(estado, 500)
        assert.equal(datos.error, 'No se pudo comprobar tu perfil. Intenta de nuevo.')
        assert.deepEqual(efectos(), [])
      })

      if (r.ajeno) {
        test('recurso ajeno o inexistente: el mismo 404 y sin escribir', async () => {
          const antes = structuredClone(tablas)
          const ajeno = await enviar(r, 'token-dueno', r.ajeno)
          const inexistente = await enviar(r, 'token-dueno', r.inexistente)
          assert.equal(ajeno.estado, 404)
          assert.deepEqual(ajeno, inexistente)
          assert.deepEqual(efectos(), [])
          assert.deepEqual(tablas, antes)
        })
      }

      test(`el dueño: ${r.exito}`, async () => {
        assert.equal((await enviar(r, 'token-dueno')).estado, r.exito)
      })
    })
  }
})

describe('POST /propiedades', () => {
  test('el dueño sale de la sesión y el servidor fija estado y archivada', async () => {
    const cuerpo = { ...NUEVA, id_propietario: 2, estado: 'alquilado', archivada: true, id_propiedad: 1, campo_nuevo: 'x' }
    const { estado, datos } = await pedir('POST', '/propiedades', { token: 'token-dueno', cuerpo })
    assert.equal(estado, 201)
    assert.deepEqual(datos, { id_propiedad: 900, ...NUEVA, id_propietario: 1, estado: 'disponible', archivada: false })
  })

  test('sin id_ubicacion responde 400 sin escribir', async () => {
    const sinUbicacion = { ...NUEVA }
    delete sinUbicacion.id_ubicacion
    assert.equal((await pedir('POST', '/propiedades', { token: 'token-dueno', cuerpo: sinUbicacion })).estado, 400)
    assert.deepEqual(efectos(), [])
  })

  for (const [caso, id, esperado] of [['propia', 5, 201], ['libre', 7, 201], ['de otro dueño', 6, 404], ['compartida con otro dueño', 8, 404]]) {
    test(`con una ubicación ${caso}: ${esperado}`, async () => {
      const { estado } = await pedir('POST', '/propiedades', { token: 'token-dueno', cuerpo: { ...NUEVA, id_ubicacion: id } })
      assert.equal(estado, esperado)
      if (esperado === 404) assert.deepEqual(efectos(), [])
    })
  }
})

describe('PUT /propiedades/:id', () => {
  // Los mismos campos que envía PanelAdmin.jsx al editar
  const EDICION = {
    id_ubicacion: 5, titulo: 'Casa nueva', descripcion: '', tipo: 'casa', precio_mensual: 12500.5, habitaciones: 3, banos: 2,
    metros_cuadrados: null, acepta_estadias_cortas: false, estancia_minima_noches: 2
  }
  const PROTEGIDOS = {
    id_propiedad: 99, id_propietario: 2, archivada: true, estado: 'disponible', created_at: '2020-01-01', campo_nuevo: 'x'
  }
  const actualizar = (cuerpo, id = 11) => pedir('PUT', `/propiedades/${id}`, { token: 'token-dueno', cuerpo })
  const fila = (id) => tablas.propiedades.find(p => p.id_propiedad === id)

  test('guarda completo lo que envía el panel, incluidos false, null y texto vacío', async () => {
    const original = { ...fila(11) }
    assert.equal((await actualizar(EDICION)).estado, 200)
    assert.deepEqual(fila(11), { ...original, ...EDICION })
  })

  test('ignora los campos protegidos', async () => {
    const original = { ...fila(11) }
    assert.equal((await actualizar({ ...EDICION, ...PROTEGIDOS })).estado, 200)
    assert.deepEqual(fila(11), { ...original, ...EDICION })
  })

  test('no toca los campos que no se envían', async () => {
    const original = { ...fila(11) }
    assert.equal((await actualizar({ titulo: 'Otro' })).estado, 200)
    assert.deepEqual(fila(11), { ...original, titulo: 'Otro' })
  })

  for (const [caso, cuerpo] of [['un cuerpo vacío', {}], ['solo campos protegidos', PROTEGIDOS]]) {
    test(`con ${caso} responde 400 y no escribe`, async () => {
      assert.equal((await actualizar(cuerpo)).estado, 400)
      assert.deepEqual(efectos(), [])
    })
  }

  test('reenviar la ubicación compartida actual no la comprueba: se puede editar el título', async () => {
    for (const id_ubicacion of [8, '8']) {
      assert.equal((await actualizar({ id_ubicacion, titulo: 'Casa editada' }, 10)).estado, 200)
    }
    assert.equal(fila(10).titulo, 'Casa editada')
    assert.ok(!accesos.some(a => a.tabla === 'ubicaciones'))
  })

  for (const [caso, id, esperado] of [['compartida con otro dueño', 8, 404], ['de otro dueño', 6, 404], ['inexistente', 999, 404], ['libre', 7, 200]]) {
    test(`mover una propiedad propia a una ubicación ${caso}: ${esperado}`, async () => {
      const antes = structuredClone(tablas)
      assert.equal((await actualizar({ id_ubicacion: id, titulo: 'Movida' })).estado, esperado)
      if (esperado === 404) {
        assert.deepEqual(efectos(), [])
        assert.deepEqual(tablas, antes)
      } else {
        assert.equal(fila(11).id_ubicacion, id)
      }
    })
  }
})

describe('DELETE /propiedades/:id (sin cambios en este PR)', () => {
  test('sin token 401, inexistente 404, ajena 403, sin escribir', async () => {
    assert.equal((await pedir('DELETE', '/propiedades/11')).estado, 401)
    assert.equal((await pedir('DELETE', '/propiedades/999', { token: 'token-dueno' })).estado, 404)
    assert.equal((await pedir('DELETE', '/propiedades/20', { token: 'token-dueno' })).estado, 403)
    assert.deepEqual(efectos(), [])
  })

  test('con una reserva pendiente responde 409 sin escribir', async () => {
    assert.equal((await pedir('DELETE', '/propiedades/10', { token: 'token-dueno' })).estado, 409)
    assert.deepEqual(efectos(), [])
  })

  test('el dueño la elimina, y también su ubicación si nadie más la usa', async () => {
    const { estado, datos } = await pedir('DELETE', '/propiedades/11', { token: 'token-dueno' })
    assert.equal(estado, 200)
    assert.equal(datos.accion, 'eliminada')
    assert.ok(!tablas.propiedades.some(p => p.id_propiedad === 11))
    assert.ok(!tablas.ubicaciones.some(u => u.id_ubicacion === 5))
  })
})

describe('PUT /ubicaciones/:id', () => {
  for (const [caso, id] of [['compartida con otro dueño', 8], ['que ninguna propiedad usa', 7]]) {
    test(`una ubicación ${caso} responde 404 sin escribir`, async () => {
      const antes = structuredClone(tablas)
      assert.equal((await pedir('PUT', `/ubicaciones/${id}`, { token: 'token-dueno', cuerpo: { direccion: 'Otra' } })).estado, 404)
      assert.deepEqual(efectos(), [])
      assert.deepEqual(tablas, antes)
    })
  }

  test('valida los datos antes de buscar la ubicación', async () => {
    const { estado } = await pedir('PUT', '/ubicaciones/6', { token: 'token-dueno', cuerpo: { latitud: 200, longitud: 0 } })
    assert.equal(estado, 400)
    assert.ok(!accesos.some(a => a.tabla === 'ubicaciones'))
  })
})

describe('POST /imagenes/upload', () => {
  const subir = (opciones) => pedir('POST', '/imagenes/upload', { token: 'token-dueno', cuerpo: formulario(opciones) })

  for (const [formato, contentType] of [['png', 'image/png'], ['jpg', 'image/jpeg'], ['webp', 'image/webp']]) {
    test(`${formato}: el tipo y la extensión salen de los bytes, no del nombre ni del MIME`, async () => {
      const { estado } = await subir({ contenido: IMAGENES[formato], nombre: 'virus.exe', tipo: 'application/x-msdownload' })
      assert.equal(estado, 201)
      assert.equal(subidas.length, 1)
      assert.match(subidas[0].nombre, new RegExp(String.raw`^propiedad-10-\d+-[0-9a-f-]{36}\.${formato}$`))
      assert.equal(subidas[0].opciones.contentType, contentType)
    })
  }

  test('un archivo de texto con nombre .png responde 400 sin tocar Storage', async () => {
    const { estado } = await subir({ contenido: Buffer.from('esto no es una imagen'), nombre: 'foto.png', tipo: 'image/png' })
    assert.equal(estado, 400)
    assert.deepEqual(efectos(), [])
  })

  test('sin id_propiedad responde 400 sin tocar la base de la propiedad ni Storage', async () => {
    assert.equal((await subir({ id_propiedad: null })).estado, 400)
    assert.deepEqual(efectos(), [])
    assert.ok(!accesos.some(a => a.tabla === 'propiedades'))
  })

  test('un id_propiedad con una ruta no llega al nombre del archivo: 404', async () => {
    assert.equal((await subir({ id_propiedad: '../10' })).estado, 404)
    assert.deepEqual(efectos(), [])
  })

  test('un archivo de más de 5 MB responde 413 sin tocar Storage', async () => {
    const grande = Buffer.concat([IMAGENES.png, Buffer.alloc(5 * 1024 * 1024)])
    assert.equal((await subir({ contenido: grande })).estado, 413)
    assert.deepEqual(efectos(), [])
  })

  test('como portada desmarca las demás de esa propiedad', async () => {
    assert.equal((await subir({ es_portada: 'true' })).estado, 201)
    const deLaPropiedad = tablas.imagenes_propiedad.filter(i => i.id_propiedad === 10)
    assert.deepEqual(deLaPropiedad.filter(i => i.es_portada).map(i => i.id_imagen), [900])
    assert.equal(tablas.imagenes_propiedad.find(i => i.id_imagen === 60).es_portada, true)
  })
})

describe('imágenes existentes', () => {
  test('PUT portada cambia solo las imágenes de esa propiedad', async () => {
    assert.equal((await pedir('PUT', '/imagenes/51/portada', { token: 'token-dueno' })).estado, 200)
    const portadas = tablas.imagenes_propiedad.filter(i => i.es_portada).map(i => i.id_imagen)
    assert.deepEqual(portadas, [51, 60])
  })

  test('DELETE borra solo esa imagen', async () => {
    assert.equal((await pedir('DELETE', '/imagenes/51', { token: 'token-dueno' })).estado, 200)
    assert.deepEqual(tablas.imagenes_propiedad.map(i => i.id_imagen), [50, 60])
  })
})

describe('POST /transacciones/aprobar-reserva', () => {
  const aprobar = (cuerpo) => pedir('POST', '/transacciones/aprobar-reserva', { token: 'token-dueno', cuerpo: { id_reserva: 100, ...cuerpo } })

  for (const cuerpo of [
    { id_reserva: null }, { deposito: -1 }, { deposito: 'abc' }, { deposito: 100000000 }, { deposito: true },
    { instrucciones_checkin: 'x'.repeat(2001) }, { instrucciones_checkin: 123 }
  ]) {
    test(`con ${JSON.stringify(cuerpo).slice(0, 60)} responde 400 sin consultar la reserva`, async () => {
      assert.equal((await aprobar(cuerpo)).estado, 400)
      assert.ok(!accesos.some(a => a.tabla === 'reservas'))
      assert.deepEqual(efectos(), [])
    })
  }

  test('envía a la función el depósito y las instrucciones normalizados', async () => {
    const { estado } = await aprobar({ id_reserva: '100', deposito: '1500.50', instrucciones_checkin: '  Código 1234  ' })
    assert.equal(estado, 200)
    assert.deepEqual(rpcs, [{
      nombre: 'fn_aprobar_reserva',
      parametros: { p_id_reserva: 100, p_deposito: 1500.5, p_instrucciones_checkin: 'Código 1234' }
    }])
  })

  test('sin depósito ni instrucciones envía null', async () => {
    assert.equal((await aprobar({ deposito: null, instrucciones_checkin: '   ' })).estado, 200)
    assert.deepEqual(rpcs[0].parametros, { p_id_reserva: 100, p_deposito: null, p_instrucciones_checkin: null })
  })

  test('acepta 2,000 caracteres de instrucciones y un depósito de 0', async () => {
    assert.equal((await aprobar({ deposito: 0, instrucciones_checkin: 'x'.repeat(2000) })).estado, 200)
  })
})

describe('aprobar-reserva: cruce con reservas aprobadas', () => {
  // La reserva 100 es de la propiedad 10, del 2027-01-01 al 2027-01-10
  const otraReserva = (cambios) => tablas.reservas.push({
    id_reserva: 300, id_propiedad: 10, id_inquilino: 1, fecha_inicio: '2027-01-05', fecha_fin: '2027-01-15', estado: 'aprobada', ...cambios
  })
  const aprobar = () => pedir('POST', '/transacciones/aprobar-reserva', { token: 'token-dueno', cuerpo: { id_reserva: 100 } })

  for (const [caso, fechas] of [
    ['se cruza con una aprobada', {}],
    ['la aprobada termina el día que empieza esta', { fecha_inicio: '2026-12-20', fecha_fin: '2027-01-01' }],
    ['la aprobada empieza el día que termina esta', { fecha_inicio: '2027-01-10', fecha_fin: '2027-01-20' }]
  ]) {
    test(`${caso}: 409 sin llamar a la función`, async () => {
      otraReserva(fechas)
      const antes = structuredClone(tablas)
      const { estado, datos } = await aprobar()
      assert.equal(estado, 409)
      assert.equal(datos.error, 'Estas fechas se cruzan con una reserva ya aprobada de esta propiedad')
      assert.deepEqual(rpcs, [])
      assert.deepEqual(efectos(), [])
      assert.deepEqual(tablas, antes)
    })
  }

  for (const estado of ['pendiente', 'rechazada', 'cancelada']) {
    test(`un cruce solo con una reserva ${estado} no bloquea`, async () => {
      otraReserva({ estado })
      assert.equal((await aprobar()).estado, 200)
      assert.equal(rpcs.length, 1)
    })
  }

  test('una aprobada de otra propiedad con las mismas fechas no bloquea', async () => {
    otraReserva({ id_propiedad: 11, fecha_inicio: '2027-01-01', fecha_fin: '2027-01-10' })
    assert.equal((await aprobar()).estado, 200)
    assert.equal(rpcs.length, 1)
  })

  test('sin cruce con la aprobada (días distintos) no bloquea', async () => {
    otraReserva({ fecha_inicio: '2027-01-11', fecha_fin: '2027-01-20' })
    assert.equal((await aprobar()).estado, 200)
  })

  test('la reserva ya aprobada no cuenta como cruce consigo misma', async () => {
    // Llega a la función, que en la base real la rechaza por no estar pendiente
    tablas.reservas[0].estado = 'aprobada'
    assert.equal((await aprobar()).estado, 200)
    assert.equal(rpcs.length, 1)
  })

  test('si falla la consulta de cruces: 500 sin llamar a la función', async () => {
    falloEnCruces = true
    const { estado, datos } = await aprobar()
    assert.equal(estado, 500)
    assert.equal(datos.error, 'fallo de la base')
    assert.deepEqual(rpcs, [])
  })
})

describe('PUT /reservas/:id', () => {
  const actualizar = (cuerpo) => pedir('PUT', '/reservas/100', { token: 'token-dueno', cuerpo })

  test('rechaza una reserva pendiente e ignora los demás campos', async () => {
    const original = { ...tablas.reservas[0] }
    const { estado, datos } = await actualizar({
      estado: 'rechazada', id_reserva: 9, id_inquilino: 2, id_propiedad: 20, fecha_inicio: '2030-01-01', fecha_fin: '2030-02-01'
    })
    assert.equal(estado, 200)
    assert.equal(datos.id_reserva, 100)
    assert.deepEqual(tablas.reservas[0], { ...original, estado: 'rechazada' })
  })

  for (const cuerpo of [{ estado: 'aprobada' }, { estado: 'cancelada' }, { estado: 'pendiente' }, {}, { id_inquilino: 2, id_propiedad: 20 }]) {
    test(`con ${JSON.stringify(cuerpo)} responde 400 y no escribe`, async () => {
      assert.equal((await actualizar(cuerpo)).estado, 400)
      assert.deepEqual(efectos(), [])
    })
  }

  for (const estado of ['aprobada', 'rechazada', 'cancelada']) {
    test(`responde 409 si la reserva ya está ${estado}, sin cambiarla`, async () => {
      tablas.reservas[0].estado = estado
      const antes = structuredClone(tablas.reservas)
      const respuesta = await actualizar({ estado: 'rechazada' })
      assert.equal(respuesta.estado, 409)
      assert.equal(respuesta.datos.error, 'Solo se puede rechazar una reserva pendiente')
      assert.deepEqual(tablas.reservas, antes)
    })
  }
})

// Express 4 entrega {} si no llega cuerpo; Express 5 entregaría undefined
describe('peticiones sin cuerpo', () => {
  for (const ruta of ['/reservas/100', '/propiedades/10']) {
    test(`PUT ${ruta} responde 400 y no escribe`, async () => {
      assert.equal((await pedir('PUT', ruta, { token: 'token-dueno' })).estado, 400)
      assert.deepEqual(efectos(), [])
    })
  }
})

test('favoritos.js sigue cargando el SELECT de propiedades.js', async () => {
  const { SELECT } = await import('../src/routes/propiedades.js')
  const favoritos = await import('../src/routes/favoritos.js')
  assert.equal(typeof favoritos.default, 'function')
  assert.match(SELECT, /PROPIETARIOS:propietarios/)
})
