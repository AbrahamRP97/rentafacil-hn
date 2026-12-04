import { Router } from 'express'
import supabase from '../db.js'
import { usuarioDelToken } from '../utils/auth.js'
import { SELECT } from './propiedades.js'

const router = Router()

// Devuelve el inquilino de la sesión, o responde 401/403 y devuelve null
async function inquilinoDelToken(req, res) {
  const user = await usuarioDelToken(req)
  if (!user) {
    res.status(401).json({ error: 'Inicia sesión para ver tus favoritos' })
    return null
  }

  const { data: inquilino, error } = await supabase
    .from('inquilinos').select('id_inquilino').eq('auth_user_id', user.id).maybeSingle()
  if (error) {
    res.status(500).json({ error: error.message })
    return null
  }
  if (!inquilino) {
    res.status(403).json({ error: 'Solo los inquilinos pueden tener favoritos' })
    return null
  }
  return inquilino
}

function idPropiedadValido(valor) {
  const id = Number(valor)
  return Number.isInteger(id) && id > 0 ? id : null
}

// GET /api/favoritos — propiedades favoritas del inquilino, mismo formato que /api/propiedades
router.get('/', async (req, res) => {
  try {
    const inquilino = await inquilinoDelToken(req, res)
    if (!inquilino) return

    const { data, error } = await supabase
      .from('favoritos')
      .select(`fecha_creacion, PROPIEDADES:propiedades(${SELECT})`)
      .eq('id_inquilino', inquilino.id_inquilino)
      .order('fecha_creacion', { ascending: false })
    if (error) return res.status(500).json({ error: error.message })

    const propiedades = (data || [])
      .map(f => f.PROPIEDADES)
      .filter(p => p && !p.archivada)
    res.json(propiedades)
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// POST /api/favoritos — agrega una propiedad (si ya estaba, no se duplica)
router.post('/', async (req, res) => {
  try {
    const inquilino = await inquilinoDelToken(req, res)
    if (!inquilino) return

    const id_propiedad = idPropiedadValido(req.body?.id_propiedad)
    if (!id_propiedad) return res.status(400).json({ error: 'id_propiedad no es válido' })

    const { data: prop, error: errProp } = await supabase
      .from('propiedades')
      .select('id_propiedad, archivada')
      .eq('id_propiedad', id_propiedad)
      .maybeSingle()
    if (errProp) return res.status(500).json({ error: errProp.message })
    if (!prop || prop.archivada) return res.status(404).json({ error: 'Propiedad no encontrada' })

    const { error } = await supabase
      .from('favoritos')
      .upsert(
        [{ id_inquilino: inquilino.id_inquilino, id_propiedad }],
        { onConflict: 'id_inquilino,id_propiedad', ignoreDuplicates: true }
      )
    if (error) return res.status(500).json({ error: error.message })

    res.status(201).json({ id_propiedad, es_favorito: true })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// DELETE /api/favoritos/:id_propiedad — quita una propiedad de favoritos
router.delete('/:id_propiedad', async (req, res) => {
  try {
    const inquilino = await inquilinoDelToken(req, res)
    if (!inquilino) return

    const id_propiedad = idPropiedadValido(req.params.id_propiedad)
    if (!id_propiedad) return res.status(400).json({ error: 'id_propiedad no es válido' })

    const { error } = await supabase
      .from('favoritos')
      .delete()
      .eq('id_inquilino', inquilino.id_inquilino)
      .eq('id_propiedad', id_propiedad)
    if (error) return res.status(500).json({ error: error.message })

    res.json({ id_propiedad, es_favorito: false })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

export default router
