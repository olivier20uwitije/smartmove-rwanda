import * as scheduleService from '../services/schedule.service.js';
import { sendSuccess } from '../utils/response.js';

export async function listSchedules(req, res, next) {
  try { return sendSuccess(res, { data: await scheduleService.listSchedules(req.auth, req.query) }); }
  catch (e) { return next(e); }
}
export async function createSchedule(req, res, next) {
  try { return sendSuccess(res, { data: await scheduleService.createSchedule(req.auth, req.validated?.body || req.body, req), message: 'Schedule created', statusCode: 201 }); }
  catch (e) { return next(e); }
}
export async function updateSchedule(req, res, next) {
  try { return sendSuccess(res, { data: await scheduleService.updateSchedule(req.auth, req.params.id, req.validated?.body || req.body, req), message: 'Schedule updated' }); }
  catch (e) { return next(e); }
}
