import { asyncHandler } from '../middleware/error.middleware.js';
import { sendSuccess } from '../utils/response.js';
import * as dashboardService from '../services/dashboard.service.js';

export const summary = asyncHandler(async (req, res) => {
  const data = await dashboardService.getDashboardSummary(req.auth);
  return sendSuccess(res, {
    message: 'Dashboard summary loaded',
    data,
  });
});

export const resource = asyncHandler(async (req, res) => {
  const data = await dashboardService.getDashboardResource(
    req.auth,
    req.params.resource,
    req.query,
  );
  return sendSuccess(res, {
    message: 'Dashboard resource loaded',
    data,
  });
});

export const action = asyncHandler(async (req, res) => {
  const data = await dashboardService.performDashboardAction(
    req.auth,
    req.params.action,
    req.body || {},
    req,
  );
  return sendSuccess(res, {
    message: 'Action completed',
    data,
  });
});

export const health = asyncHandler(async (req, res) => {
  const data = await dashboardService.getSystemHealth(req.auth);
  return sendSuccess(res, {
    message: 'System health',
    data,
  });
});

export default {
  summary,
  resource,
  action,
  health,
};
