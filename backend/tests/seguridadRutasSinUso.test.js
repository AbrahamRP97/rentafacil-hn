// Rutas que el frontend no usa: solo el administrador. Monta las rutas reales con Supabase
// simulado; no lee .env ni sale a la red.
import { test, describe, before, after, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'

const USUARIOS = {
  'token-ana': { id: 'auth-ana', email: 'ana@prueba.hn', user_metadata: { rol: 'inquilino' } },
  'token-dueno': { id: 'auth-dueno', email: 'dueno@prueba.hn', user_metadata: { rol: 'anfitrion' } },
  'token-admin': { id: 'auth-admin', email: 'admin@prueba.hn', app_metadata: { es_admin: true } }
}

let tablas
// Toda consulta a la base o a Storage, también las lecturas
let accesos

function reiniciar() {
  tablas = {
    inquilinos: [{ id_inquilino: 1, auth_user_id: 'auth-ana', email: 'ana@prueba.hn', dni: '111' }],
    propietarios: [{ id_propietario: 1, auth_user_id: 'auth-dueno', email: 'dueno@prueba.hn', dni: '222' }],
    ubicaciones: [{ id_ubicacion: 5, departamento: 'Cortés', municipio: 'San Pedro Sula', direccion: 'Calle 1' }],
    reservas: [{ id_reserva: 100, id_propiedad: 10, id_inquilino: 1, estado: 'pendiente' }],
    calificaciones: [{ id_calificacion: 1, id_contrato: 1, tipo_autor: 'inquilino', puntuacion: 5 }],
    imagenes_propiedad: []
  }
  accesos = []
}

function consulta(tabla) {
  const filtros = []
  let accion = 'select'
  let valores
  let unica = false
  let obligatoria = false

  const ejecutar = () => {
    accesos.push({ tabla, accion })

    if (accion === 'insert') {
      tablas[tabla].push(...valores)
      return { data: valores, error: null }
    }

    const filas = tablas[tabla].filter(f => filtros.every(filtro => filtro(f)))
    if (accion === 'delete') tablas[tabla] = tablas[tabla].filter(f => !filas.includes(f))
    if (obligatoria && filas.length !== 1) return { data: null, error: { message: 'sin filas' } }
    return { data: unica ? filas[0] ?? null : filas, error: null }
  }

  const q = {
    select() { return q },
    insert(v) { accion = 'insert'; valores = v; return q },
    delete() { accion = 'delete'; return q },
    eq(campo, valor) { filtros.push(f => String(f[campo]) === String(valor)); return q },
    single() { unica = true; obligatoria = true; return q },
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
    from: consulta,
    storage: {
      from: (bucket) => {
        accesos.push({ tabla: `storage:${bucket}`, accion: 'storage' })
        return {}
      }
    }
  }
})

const routers = {}
for (const nombre of ['inquilinos', 'propietarios', 'ubicaciones', 'reservas', 'calificaciones', 'imagenes']) {
  routers[nombre] = (await import(`../src/routes/${nombre}.js`)).default
}

let servidor
let base

before(async () => {
  const app = express()
  app.use(express.json())
  for (const [nombre, router] of Object.entries(routers)) app.use(`/${nombre}`, router)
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
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo)
  })
  return { estado: res.status, datos: await res.json() }
}

const CERRADAS = [
  { metodo: 'GET', ruta: '/inquilinos', exito: 200, acceso: ['inquilinos', 'select'] },
  { metodo: 'GET', ruta: '/propietarios', exito: 200, acceso: ['propietarios', 'select'] },
  { metodo: 'GET', ruta: '/ubicaciones', exito: 200, acceso: ['ubicaciones', 'select'] },
  { metodo: 'DELETE', ruta: '/ubicaciones/5', exito: 200, acceso: ['ubicaciones', 'delete'] },
  { metodo: 'GET', ruta: '/reservas/100', exito: 200, acceso: ['reservas', 'select'] },
  { metodo: 'GET', ruta: '/calificaciones', exito: 200, acceso: ['calificaciones', 'select'] },
  { metodo: 'GET', ruta: '/calificaciones/1', exito: 200, acceso: ['calificaciones', 'select'] },
  { metodo: 'DELETE', ruta: '/calificaciones/1', exito: 200, acceso: ['calificaciones', 'delete'] },
  {
    metodo: 'POST',
    ruta: '/imagenes',
    cuerpo: { id_propiedad: 10, url_imagen: 'https://ejemplo.hn/foto.jpg' },
    exito: 201,
    acceso: ['imagenes_propiedad', 'insert']
  }
]

describe('rutas sin uso en el frontend: solo el administrador', () => {
  for (const { metodo, ruta, cuerpo, exito, acceso } of CERRADAS) {
    test(`${metodo} ${ruta}`, async () => {
      const antes = structuredClone(tablas)
      for (const [token, esperado] of [[undefined, 401], ['token-falso', 401], ['token-ana', 403], ['token-dueno', 403]]) {
        assert.equal((await pedir(metodo, ruta, { token, cuerpo })).estado, esperado)
      }
      assert.deepEqual(accesos, [])
      assert.deepEqual(tablas, antes)

      assert.equal((await pedir(metodo, ruta, { token: 'token-admin', cuerpo })).estado, exito)
      assert.deepEqual(accesos.map(a => [a.tabla, a.accion]), [acceso])
    })
  }
})

describe('rutas que el frontend usa: siguen públicas en este PR', () => {
  for (const ruta of ['/reservas', '/inquilinos/1', '/propietarios/1', '/ubicaciones/5', '/inquilinos/auth/auth-ana']) {
    test(`GET ${ruta} responde sin sesión`, async () => {
      assert.equal((await pedir('GET', ruta)).estado, 200)
    })
  }

  test('POST /ubicaciones/geocodificar no pide sesión', async () => {
    // Sin municipio ni dirección responde 400 antes de llamar a Nominatim
    const { estado } = await pedir('POST', '/ubicaciones/geocodificar', { cuerpo: {} })
    assert.equal(estado, 400)
    assert.deepEqual(accesos, [])
  })
})
