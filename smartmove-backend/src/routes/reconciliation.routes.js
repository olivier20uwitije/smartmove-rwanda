import { Router } from 'express';
import * as reconciliationController from '../controllers/reconciliation.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermission('payments.read_company', 'payments.read_all', 'reports.finance'),
  reconciliationController.summary,
);
router.post(
  '/run',
  requirePermission('payments.read_company', 'payments.read_all', 'reports.finance'),
  reconciliationController.run,
);

export default router;
