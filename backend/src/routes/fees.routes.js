import { Router } from 'express'
import { listParentStudentFees, listStudentFees, upsertStudentFee } from '../controllers/fees.controller.js'
import { requireAuth } from '../middleware/auth.middleware.js'

const router = Router()

router.use(requireAuth)
router.get('/parent/children', listParentStudentFees)
router.get('/students', listStudentFees)
router.put('/students/:studentId', upsertStudentFee)

export default router
