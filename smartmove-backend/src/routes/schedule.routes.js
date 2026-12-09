import { Router } from 'express';
import * as scheduleController from '../controllers/schedule.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';

const router = Router();
router.use(authenticate);
router.get('/', requirePermission('schedules.read'), scheduleController.listSchedules);
router.post('/', requirePermission('schedules.manage'), scheduleController.createSchedule);
router.patch('/:id', requirePermission('schedules.manage'), scheduleController.updateSchedule);
export default router;
