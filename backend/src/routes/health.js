import { Router } from 'express'

const router = Router()

// GET /api/health — confirma que la API responde; no consulta la base de datos
router.get('/', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

export default router
