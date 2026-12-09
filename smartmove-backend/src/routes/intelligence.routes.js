import { Router } from 'express';
import * as intelligenceController from '../controllers/intelligence.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import { assistantMessageSchema } from '../validators/intelligence.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/travel',
  requirePermission('schedules.read', 'routes.read'),
  intelligenceController.travel,
);
router.post(
  '/assistant',
  requirePermission('dashboard.view', '*'),
  validate(assistantMessageSchema),
  intelligenceController.assistant,
);

export default router;
