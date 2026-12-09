import { Router } from 'express';
import * as dashboardController from '../controllers/dashboard.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/summary', requirePermission('dashboard.view', '*'), dashboardController.summary);
router.get('/health', requirePermission('system.health'), dashboardController.health);
router.get('/resources/:resource', dashboardController.resource);
router.post('/actions/:action', dashboardController.action);

export default router;
