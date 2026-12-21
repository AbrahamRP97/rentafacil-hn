// Andamiaje común de las pruebas del backend: Supabase simulado y un servidor Express local.
// No es un archivo de prueba: node --test solo ejecuta los *.test.js.
import { before, after, mock } from 'node:test'
import express from 'express'

// Sustituye db.js por una base simulada. Hay que llamarla antes de importar las rutas con
// import() dinámico: un import estático cargaría la base real antes del mock.
export function simularBase({ usuarios, from, storage, rpc }) {
  mock.module('../../src/db.js', {
    defaultExport: {
      auth: {
        getUser: async (token) => {
          const user = usuarios[token]
          return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'token inválido' } }
        }
      },
      from,
      storage,
      rpc
    }
  })
}

// Las partes de primer nivel de un select: 'a, B:t(c, d)' da ['a', ' B:t(c, d)']
function partes(columnas) {
  const lista = []
  let nivel = 0
  let inicio = 0
  for (let i = 0; i < columnas.length; i++) {
    if (columnas[i] === '(') nivel++
    else if (columnas[i] === ')') nivel--
    else if (columnas[i] === ',' && nivel === 0) {
      lista.push(columnas.slice(inicio, i))
      inicio = i + 1
    }
  }
  lista.push(columnas.slice(inicio))
  return lista
}

// Las relaciones de un select de supabase-js: 'a, B:tabla(c, D:otra(e))' da
// [{ alias: 'B', tabla: 'tabla', columnas: 'c, D:otra(e)', hijas: [{ alias: 'D', tabla: 'otra', columnas: 'e', hijas: [] }] }]
function relaciones(columnas = '') {
  return partes(columnas).flatMap(parte => {
    const relacion = /^\s*(\w+):(\w+)\((.*)\)\s*$/s.exec(parte)
    return relacion ? [{ alias: relacion[1], tabla: relacion[2], columnas: relacion[3], hijas: relaciones(relacion[3]) }] : []
  })
}

// Las columnas sueltas pedidas, o null si se piden todas ('*' o un select sin columnas)
function camposPedidos(columnas) {
  if (columnas === undefined) return null
  const campos = partes(columnas).map(parte => parte.trim()).filter(parte => !parte.includes('('))
  return campos.includes('*') ? null : campos
}

// Tablas en memoria con lo que usan las rutas de supabase-js. bd.tablas, bd.accesos y bd.subidas se
// reinician desde cada prueba. llaves da la llave primaria de cada tabla: la que se asigna al insertar
// (900, 901...) y la que une las relaciones, solo de muchos a uno (contratos.id_reserva → reservas).
// Por defecto las columnas pedidas se ignoran y cada fila sale completa; con proyectarColumnas solo
// salen las pedidas, también dentro de las relaciones. bd.fallo(consulta) devuelve el error que
// debe dar esa consulta ({ tabla, accion, operadores }) o null
export function simularTablas({ llaves, proyectarColumnas = false }) {
  const bd = { tablas: {}, accesos: [], subidas: [], fallo: () => null }

  const recortar = (fila, columnas) => {
    const campos = proyectarColumnas && camposPedidos(columnas)
    return campos ? Object.fromEntries(campos.filter(campo => campo in fila).map(campo => [campo, fila[campo]])) : fila
  }

  // Las relaciones se unen con la fila completa: la llave puede no estar entre las columnas pedidas
  const anidar = (fila, columnas, lista) => lista.length === 0 ? recortar(fila, columnas) : {
    ...recortar(fila, columnas),
    ...Object.fromEntries(lista.map(({ alias, tabla, columnas: columnasHija, hijas }) => {
      const llave = llaves[tabla]
      const relacionada = bd.tablas[tabla]?.find(f => String(f[llave]) === String(fila[llave]))
      return [alias, relacionada ? anidar(relacionada, columnasHija, hijas) : null]
    }))
  }

  const comparar = (campo, ascendente) => (a, b) => ((a[campo] > b[campo]) - (a[campo] < b[campo])) * (ascendente ? 1 : -1)

  function consulta(tabla) {
    const condiciones = []
    const estado = {
      accion: 'select', valores: null, unica: false, cuenta: false, columnas: undefined, relaciones: [], operadores: [], orden: null
    }
    const filtro = (operador, condicion) => {
      estado.operadores.push(operador)
      condiciones.push(condicion)
      return q
    }

    const resolver = () => {
      bd.accesos.push({ tabla, accion: estado.accion })
      const error = bd.fallo({ tabla, accion: estado.accion, operadores: estado.operadores })
      if (error) return { data: null, error }

      if (estado.accion === 'insert') {
        const filas = estado.valores.map((fila, i) => ({ [llaves[tabla]]: 900 + i, ...fila }))
        bd.tablas[tabla].push(...filas)
        return { data: filas.map(fila => recortar(fila, estado.columnas)), error: null }
      }

      const elegidas = bd.tablas[tabla].filter(fila => condiciones.every(cumple => cumple(fila)))
      if (estado.accion === 'update') elegidas.forEach(fila => Object.assign(fila, estado.valores))
      if (estado.accion === 'delete') bd.tablas[tabla] = bd.tablas[tabla].filter(fila => !elegidas.includes(fila))
      if (estado.cuenta) return { count: elegidas.length, error: null }
      const ordenadas = estado.orden ? [...elegidas].sort(estado.orden) : elegidas
      const filas = ordenadas.map(fila => anidar(fila, estado.columnas, estado.relaciones))
      return { data: estado.unica ? filas[0] ?? null : filas, error: null }
    }

    const q = {
      select(columnas, opciones) {
        estado.cuenta = Boolean(opciones?.head)
        estado.columnas = columnas
        estado.relaciones = relaciones(columnas)
        return q
      },
      order(campo, { ascending = true } = {}) { estado.orden = comparar(campo, ascending); return q },
      insert(valores) { estado.accion = 'insert'; estado.valores = valores; return q },
      update(valores) { estado.accion = 'update'; estado.valores = valores; return q },
      delete() { estado.accion = 'delete'; return q },
      eq: (campo, valor) => filtro('eq', fila => String(fila[campo]) === String(valor)),
      neq: (campo, valor) => filtro('neq', fila => String(fila[campo]) !== String(valor)),
      // Fechas AAAA-MM-DD: comparar el texto equivale a comparar las fechas
      lte: (campo, valor) => filtro('lte', fila => fila[campo] <= valor),
      gte: (campo, valor) => filtro('gte', fila => fila[campo] >= valor),
      in: (campo, lista) => filtro('in', fila => lista.map(String).includes(String(fila[campo]))),
      maybeSingle() { estado.unica = true; return q },
      then(siCumple, siFalla) { return Promise.resolve().then(resolver).then(siCumple, siFalla) }
    }
    return q
  }

  const storage = {
    from: (bucket) => ({
      upload: async (nombre, _contenido, opciones) => {
        bd.accesos.push({ tabla: `storage:${bucket}`, accion: 'upload' })
        bd.subidas.push({ nombre, opciones })
        return { error: null }
      },
      getPublicUrl: (nombre) => {
        bd.accesos.push({ tabla: `storage:${bucket}`, accion: 'getPublicUrl' })
        return { data: { publicUrl: `https://simulado/${bucket}/${nombre}` } }
      },
      remove: async () => {
        bd.accesos.push({ tabla: `storage:${bucket}`, accion: 'remove' })
        return { error: null }
      }
    })
  }

  return { bd, consulta, storage }
}

// Monta las rutas en un puerto libre mientras corren las pruebas del archivo y devuelve
// pedir(), que responde { estado, datos }. Un cuerpo FormData se envía como multipart
export function montarServidor(rutas) {
  let servidor
  let base

  before(async () => {
    const app = express()
    // Igual que app.js: no revela la versión de Express
    app.disable('x-powered-by')
    app.use(express.json())
    for (const [prefijo, router] of Object.entries(rutas)) app.use(prefijo, router)
    await new Promise(listo => { servidor = app.listen(0, '127.0.0.1', listo) })
    base = `http://127.0.0.1:${servidor.address().port}`
  })

  after(() => {
    servidor.close()
    servidor.closeAllConnections()
  })

  async function pedir(metodo, ruta, { token, cuerpo } = {}) {
    const multipart = cuerpo instanceof FormData
    const respuesta = await fetch(base + ruta, {
      method: metodo,
      headers: {
        ...(multipart ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: multipart || cuerpo === undefined ? cuerpo : JSON.stringify(cuerpo)
    })
    return { estado: respuesta.status, datos: await respuesta.json() }
  }

  // Dirección completa de una ruta, para las pruebas que hacen fetch directo sin leer el cuerpo como JSON
  pedir.url = (ruta) => base + ruta
  return pedir
}
