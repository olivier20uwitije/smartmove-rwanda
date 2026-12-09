import { Router } from 'express';
import * as availabilityController from '../controllers/availability.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/public/trips', availabilityController.publicTrips);

router.use(authenticate);

router.get('/trips', requirePermission('schedules.read'), availabilityController.trips);

export default router;
