import * as ticketService from '../services/ticket.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getMyTickets(req, res, next) {
  try { return sendSuccess(res, { data: await ticketService.getMyTickets(req.auth) }); }
  catch (error) { return next(error); }
}

export async function getTicketById(req, res, next) {
  try { return sendSuccess(res, { data: await ticketService.getTicketById(req.auth, req.params.id) }); }
  catch (error) { return next(error); }
}

export async function scanTicket(req, res, next) {
  try {
    const data = await ticketService.scanTicket({
      auth: req.auth,
      qrValue: req.body.qrValue || req.body.qr || req.body.token,
      ticketNumber: req.body.ticketNumber,
      scheduleId: req.body.scheduleId,
      req,
    });
    return sendSuccess(res, { data, message: data.message });
  } catch (error) { return next(error); }
}

export async function getTripManifest(req, res, next) {
  try { return sendSuccess(res, { data: await ticketService.getTripManifest(req.auth, req.params.scheduleId) }); }
  catch (error) { return next(error); }
}
