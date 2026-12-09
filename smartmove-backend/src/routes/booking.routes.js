import { Router } from 'express';
import * as bookingController from '../controllers/booking.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { createBookingSchema, createSeatHoldSchema, releaseSeatHoldSchema, cancelBookingSchema } from '../validators/booking.validator.js';

const router = Router();

router.use(authenticate);

router.get('/my', requirePermission('bookings.read','bookings.read_own','bookings.read_company','bookings.read_all'), bookingController.listMyBookings);
router.get('/:id', requirePermission('bookings.read','bookings.read_own','bookings.read_company','bookings.read_all'), bookingController.getBookingById);
router.post('/', requirePermission('bookings.create'), validate({ body: createBookingSchema }), bookingController.createBooking);
router.post('/:id/cancel', requirePermission('bookings.cancel','bookings.create','bookings.manage_company'), validate({ body: cancelBookingSchema }), bookingController.cancelBooking);

router.get('/schedules/:scheduleId/seats', requirePermission('bookings.read','bookings.read_own','bookings.read_company','bookings.read_all'), bookingController.getScheduleSeats);
router.post('/seat-holds', requirePermission('bookings.create'), validate({ body: createSeatHoldSchema }), bookingController.createSeatHold);
router.post('/seat-holds/release', requirePermission('bookings.create'), validate({ body: releaseSeatHoldSchema }), bookingController.releaseSeatHold);

export default router;


