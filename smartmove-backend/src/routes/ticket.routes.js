import { Router } from 'express';
import * as ticketController from '../controllers/ticket.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';

const router = Router();
router.use(authenticate);

router.get('/my', requirePermission('tickets.read','tickets.read_own'), ticketController.getMyTickets);
router.get('/:id', requirePermission('tickets.read','tickets.read_own'), ticketController.getTicketById);
router.post('/scan', requirePermission('tickets.scan'), ticketController.scanTicket);
router.get('/manifest/:scheduleId', requirePermission('manifests.read'), ticketController.getTripManifest);

export default router;


