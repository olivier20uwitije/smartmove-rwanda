import { Router } from 'express';
import * as busController from '../controllers/bus.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import {
  cleanupUploadedFiles,
  uploadBusFiles,
} from '../middleware/upload.middleware.js';
import {
  busStatusSchema,
  createBusSchema,
  updateBusSchema,
  verifyBusSchema,
} from '../validators/bus.validator.js';

const router = Router();

router.use(authenticate);

router.get('/:id', requirePermission('fleet.read'), busController.getBus);

router.post(
  '/',
  requirePermission('fleet.manage'),
  uploadBusFiles,
  validate(createBusSchema),
  busController.createBus,
);

router.patch(
  '/:id/status',
  requirePermission('fleet.manage'),
  validate(busStatusSchema),
  busController.updateBusStatus,
);

router.patch(
  '/:id/verification',
  requirePermission('fleet.verify'),
  validate(verifyBusSchema),
  busController.verifyBus,
);

router.patch(
  '/:id',
  requirePermission('fleet.manage'),
  uploadBusFiles,
  validate(updateBusSchema),
  busController.updateBus,
);

router.use((error, req, res, next) => {
  cleanupUploadedFiles(req)
    .catch(() => {})
    .finally(() => next(error));
});

export default router;
