import { Router } from 'express'
import multer from 'multer'
import supabase from '../db.js'
import { usuarioDelToken, buscarPropietarioPorAuth, buscarInquilinoPorAuth } from '../utils/auth.js'
import { tipoDeImagen } from '../utils/tipoImagen.js'
import { leerArchivo } from '../utils/subidas.js'

const router = Router()
const BUCKET = 'fotos-perfil'
const FORMATO_TELEFONO = /^[0-9+\-\s()]{7,20}$/

// MiPerfil.jsx envía solo el archivo (foto)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 1, fields: 5, fieldSize: 1024 } // 3 MB
})

// «Mi perfil» muestra este mensaje tal cual: el detalle técnico queda solo en el registro del servidor
function errorConsulta(error) {
  console.error('Error al consultar el perfil:', error.message)
  return new Error('No se pudo consultar tu perfil. Intenta de nuevo en unos minutos.')
}

// Busca el perfil del usuario: primero como propietario y luego como inquilino
async function buscarPerfil(user) {
  const { data: prop, error: errorProp } = await buscarPropietarioPorAuth(user.id)
  if (errorProp) throw errorConsulta(errorProp)
  if (prop) return { rol: 'anfitrion', tabla: 'propietarios', llave: 'id_propietario', perfil: prop }

  const { data: inq, error: errorInq } = await buscarInquilinoPorAuth(user.id)
  if (errorInq) throw errorConsulta(errorInq)
  if (inq) return { rol: 'inquilino', tabla: 'inquilinos', llave: 'id_inquilino', perfil: inq }

  return null
}

// GET /api/perfil — datos del usuario que inició sesión
router.get('/', async (req, res) => {
  try {
    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para ver tu perfil' })

    const encontrado = await buscarPerfil(user)
    if (!encontrado) return res.status(404).json({ error: 'No se encontró tu perfil' })

    let { perfil } = encontrado
    // Si cambió su correo en Supabase Auth, se sincroniza con la tabla
    if (user.email && perfil.email !== user.email) {
      await supabase.from(encontrado.tabla).update({ email: user.email }).eq(encontrado.llave, perfil[encontrado.llave])
      perfil = { ...perfil, email: user.email }
    }

    res.json({ rol: encontrado.rol, perfil })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// POST /api/perfil — crea el perfil en la primera sesión de la cuenta.
// El usuario y el correo salen del token y el rol, de los metadatos de la cuenta; nunca del cuerpo.
router.post('/', async (req, res) => {
  try {
    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para crear tu perfil' })

    // Una cuenta tiene un solo perfil, aunque después cambie el rol en sus metadatos
    const existente = await buscarPerfil(user)
    if (existente) return res.json({ rol: existente.rol, perfil: existente.perfil })

    const [nombre, apellido, telefono, dni] = ['nombre', 'apellido', 'telefono', 'dni']
      .map(campo => String(req.body[campo] ?? '').trim())
    if (!nombre || !apellido) return res.status(400).json({ error: 'El nombre y el apellido son obligatorios' })
    if (!dni) return res.status(400).json({ error: 'El DNI es obligatorio' })
    if (dni.length > 20) return res.status(400).json({ error: 'El DNI no puede tener más de 20 caracteres' })
    if (telefono && !FORMATO_TELEFONO.test(telefono)) {
      return res.status(400).json({ error: 'El teléfono solo puede tener números, espacios, + y -' })
    }

    const rol = user.user_metadata?.rol === 'anfitrion' ? 'anfitrion' : 'inquilino'
    const { data, error } = await supabase
      .from(rol === 'anfitrion' ? 'propietarios' : 'inquilinos')
      .insert([{
        nombre: nombre.slice(0, 100),
        apellido: apellido.slice(0, 100),
        telefono: telefono || null,
        dni,
        email: user.email,
        auth_user_id: user.id
      }])
      .select()

    if (error?.code === '23505') {
      // Otra petición simultánea de la misma cuenta pudo crearlo primero
      const creado = await buscarPerfil(user)
      if (creado) return res.json({ rol: creado.rol, perfil: creado.perfil })

      if (error.message.includes('_email')) {
        return res.status(409).json({ error: 'Tu correo ya está en otro perfil. Contacta a soporte.' })
      }
      // Decisión consciente: este 409 revela que el DNI ya tiene cuenta. Se acepta porque el usuario
      // necesita saberlo para corregirlo, y la ruta exige haber iniciado sesión.
      return res.status(409).json({ error: 'Ese DNI ya está registrado en otra cuenta.' })
    }
    if (error) return res.status(500).json({ error: error.message })

    res.status(201).json({ rol, perfil: data[0] })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// PUT /api/perfil — editar datos personales (solo campos permitidos)
router.put('/', async (req, res) => {
  try {
    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para editar tu perfil' })

    const encontrado = await buscarPerfil(user)
    if (!encontrado) return res.status(404).json({ error: 'No se encontró tu perfil' })

    const { nombre, apellido, telefono, ciudad, biografia } = req.body
    const cambios = {}

    if (nombre !== undefined) {
      if (!String(nombre).trim()) return res.status(400).json({ error: 'El nombre no puede estar vacío' })
      cambios.nombre = String(nombre).trim().slice(0, 100)
    }
    if (apellido !== undefined) {
      if (!String(apellido).trim()) return res.status(400).json({ error: 'El apellido no puede estar vacío' })
      cambios.apellido = String(apellido).trim().slice(0, 100)
    }
    if (telefono !== undefined) {
      const tel = String(telefono).trim()
      if (tel && !FORMATO_TELEFONO.test(tel)) {
        return res.status(400).json({ error: 'El teléfono solo puede tener números, espacios, + y -' })
      }
      cambios.telefono = tel || null
    }
    if (ciudad !== undefined) cambios.ciudad = String(ciudad).trim().slice(0, 100)
    if (biografia !== undefined) cambios.biografia = String(biografia).trim().slice(0, 500)

    if (Object.keys(cambios).length === 0) {
      return res.status(400).json({ error: 'No hay cambios para guardar' })
    }

    const { data, error } = await supabase
      .from(encontrado.tabla)
      .update(cambios)
      .eq(encontrado.llave, encontrado.perfil[encontrado.llave])
      .select()
    if (error) return res.status(500).json({ error: error.message })

    res.json({ rol: encontrado.rol, perfil: data[0] })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// Sesión y perfil antes de leer la foto: sin ellos, Multer no llega a leer el archivo
async function exigirPerfilPropio(req, res, next) {
  try {
    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para cambiar tu foto' })

    const encontrado = await buscarPerfil(user)
    if (!encontrado) return res.status(404).json({ error: 'No se encontró tu perfil' })

    req.usuario = user
    req.perfilEncontrado = encontrado
    next()
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
}

// POST /api/perfil/foto — subir o reemplazar la foto de perfil
router.post('/foto', exigirPerfilPropio, leerArchivo(upload, 'foto', 'La foto no puede pesar más de 3 MB'), async (req, res) => {
  try {
    const { usuario: user, perfilEncontrado: encontrado } = req

    const file = req.file
    if (!file) return res.status(400).json({ error: 'No se recibió ninguna imagen' })
    const tipo = tipoDeImagen(file.buffer)
    if (!tipo) return res.status(400).json({ error: 'La foto debe ser JPG, PNG o WEBP' })

    const anterior = (encontrado.perfil.foto_url || '').split(`/${BUCKET}/`)[1]
    const nombreArchivo = `${user.id}-${Date.now()}.${tipo.extension}`

    const { error: errorSubida } = await supabase.storage
      .from(BUCKET)
      .upload(nombreArchivo, file.buffer, { contentType: tipo.contentType, upsert: false })
    if (errorSubida) return res.status(500).json({ error: `Error al subir la foto: ${errorSubida.message}` })

    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(nombreArchivo)
    const foto_url = urlData.publicUrl

    const { data, error } = await supabase
      .from(encontrado.tabla)
      .update({ foto_url })
      .eq(encontrado.llave, encontrado.perfil[encontrado.llave])
      .select()
    if (error) return res.status(500).json({ error: error.message })

    // Borra la foto anterior para no acumular archivos
    if (anterior) await supabase.storage.from(BUCKET).remove([decodeURIComponent(anterior.split('?')[0])])

    res.json({ rol: encontrado.rol, perfil: data[0] })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// DELETE /api/perfil/foto — quitar la foto de perfil
router.delete('/foto', async (req, res) => {
  try {
    const user = await usuarioDelToken(req)
    if (!user) return res.status(401).json({ error: 'Inicia sesión para cambiar tu foto' })

    const encontrado = await buscarPerfil(user)
    if (!encontrado) return res.status(404).json({ error: 'No se encontró tu perfil' })

    const anterior = (encontrado.perfil.foto_url || '').split(`/${BUCKET}/`)[1]
    if (anterior) await supabase.storage.from(BUCKET).remove([decodeURIComponent(anterior.split('?')[0])])

    const { data, error } = await supabase
      .from(encontrado.tabla)
      .update({ foto_url: null })
      .eq(encontrado.llave, encontrado.perfil[encontrado.llave])
      .select()
    if (error) return res.status(500).json({ error: error.message })

    res.json({ rol: encontrado.rol, perfil: data[0] })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

export default router