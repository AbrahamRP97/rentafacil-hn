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

  return async function pedir(metodo, ruta, { token, cuerpo } = {}) {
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
}
