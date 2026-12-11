import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'

import propietariosRouter   from './routes/propietarios.js'
import inquilinosRouter     from './routes/inquilinos.js'
import propiedadesRouter    from './routes/propiedades.js'
import ubicacionesRouter    from './routes/ubicaciones.js'
import reservasRouter       from './routes/reservas.js'
import contratosRouter      from './routes/contratos.js'
import pagosRouter          from './routes/pagos.js'
import calificacionesRouter from './routes/calificaciones.js'
import imagenesRouter       from './routes/imagenes.js'
import transaccionesRouter  from './routes/transacciones.js'
import mensajesRouter       from './routes/mensajes.js'
import comprobantesRouter   from './routes/comprobantes.js'
import pagosStripeRouter    from './routes/pagosStripe.js'
import preciosRouter        from './routes/precios.js'
import perfilRouter         from './routes/perfil.js'
import adminRouter          from './routes/admin.js'
import favoritosRouter      from './routes/favoritos.js'
import healthRouter         from './routes/health.js'

dotenv.config()

const ORIGENES_PERMITIDOS = ['https://rentafacil-hn.vercel.app', 'http://localhost:5173']
const PREVIEW_VERCEL = /^https:\/\/rentafacil-hn-[a-z0-9-]+-ceutec\.vercel\.app$/

const app = express()
app.disable('x-powered-by')
app.use(cors({
  origin: (origin, callback) => {
    // Sin Origin: curl, health checks de Render y llamadas servidor a servidor
    const permitido = !origin || ORIGENES_PERMITIDOS.includes(origin) || PREVIEW_VERCEL.test(origin)
    callback(null, permitido)
  }
}))
app.use(express.json())

app.use('/api/propietarios',   propietariosRouter)
app.use('/api/inquilinos',     inquilinosRouter)
app.use('/api/propiedades',    propiedadesRouter)
app.use('/api/ubicaciones',    ubicacionesRouter)
app.use('/api/reservas',       reservasRouter)
app.use('/api/contratos',      contratosRouter)
app.use('/api/pagos',          pagosRouter)
app.use('/api/calificaciones', calificacionesRouter)
app.use('/api/imagenes',       imagenesRouter)
app.use('/api/transacciones', transaccionesRouter)
app.use('/api/mensajes',      mensajesRouter)
app.use('/api/comprobantes',  comprobantesRouter)
app.use('/api/pagos-stripe',  pagosStripeRouter)
app.use('/api/precios',       preciosRouter)
app.use('/api/perfil',        perfilRouter)
app.use('/api/admin',         adminRouter)
app.use('/api/favoritos',     favoritosRouter)
app.use('/api/health',        healthRouter)

app.get('/', (req, res) => {
  res.json({ message: 'RentaFácil HN API funcionando ✅' })
})

const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`)
})