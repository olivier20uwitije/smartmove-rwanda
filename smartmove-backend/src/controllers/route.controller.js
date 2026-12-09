import * as routeService from '../services/route.service.js';
import { sendSuccess } from '../utils/response.js';

export async function listRoutes(req, res, next) {
  try { return sendSuccess(res, { data: await routeService.listRoutes(req.auth, req.query) }); }
  catch (e) { return next(e); }
}
export async function createRoute(req, res, next) {
  try { return sendSuccess(res, { data: await routeService.createRoute(req.auth, req.validated?.body || req.body, req), message: 'Route created', statusCode: 201 }); }
  catch (e) { return next(e); }
}
export async function updateRoute(req, res, next) {
  try { return sendSuccess(res, { data: await routeService.updateRoute(req.auth, req.params.id, req.validated?.body || req.body, req), message: 'Route updated' }); }
  catch (e) { return next(e); }
}
export async function deleteRoute(req, res, next) {
  try { return sendSuccess(res, { data: await routeService.deleteRoute(req.auth, req.params.id, req), message: 'Route deleted' }); }
  catch (e) { return next(e); }
}
