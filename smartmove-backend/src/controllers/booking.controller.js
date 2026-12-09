import * as bookingService from '../services/booking.service.js';
import { sendSuccess } from '../utils/response.js';

export async function listMyBookings(req, res, next) {
  try {
    const data = await bookingService.listMyBookings(req.auth, req.query);
    return sendSuccess(res, { data });
  } catch (error) { return next(error); }
}

export async function getBookingById(req, res, next) {
  try {
    const data = await bookingService.getBookingById(req.auth, req.params.id);
    return sendSuccess(res, { data });
  } catch (error) { return next(error); }
}

export async function createBooking(req, res, next) {
  try {
    const data = await bookingService.createBooking({ auth: req.auth, payload: req.validated.body, req });
    return sendSuccess(res, { data, message: 'Booking created. Complete payment to confirm your ticket.', statusCode: 201 });
  } catch (error) { return next(error); }
}

export async function cancelBooking(req, res, next) {
  try {
    const data = await bookingService.cancelBooking({ auth: req.auth, bookingId: req.params.id, reason: req.validated.body?.reason, req });
    return sendSuccess(res, { data, message: 'Booking cancelled' });
  } catch (error) { return next(error); }
}

export async function getScheduleSeats(req, res, next) {
  try {
    const data = await bookingService.listSeatsForSchedule(req.params.scheduleId, req.auth);
    return sendSuccess(res, { data });
  } catch (error) { return next(error); }
}

export async function createSeatHold(req, res, next) {
  try {
    const data = await bookingService.createSeatHold({ ...req.validated.body, auth: req.auth });
    return sendSuccess(res, { data, message: 'Seat reserved temporarily', statusCode: 201 });
  } catch (error) { return next(error); }
}

export async function releaseSeatHold(req, res, next) {
  try {
    const data = await bookingService.releaseSeatHold({ ...req.validated.body, auth: req.auth });
    return sendSuccess(res, { data, message: 'Seat reservation released' });
  } catch (error) { return next(error); }
}
