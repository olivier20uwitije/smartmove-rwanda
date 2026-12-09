import { Router } from 'express';
import * as routeController from '../controllers/route.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';

const router = Router();
router.use(authenticate);
router.get('/', requirePermission('routes.read'), routeController.listRoutes);
router.post('/', requirePermission('routes.manage'), routeController.createRoute);
router.patch('/:id', requirePermission('routes.manage'), routeController.updateRoute);
router.delete('/:id', requirePermission('routes.manage'), routeController.deleteRoute);
export default router;
