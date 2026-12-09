import { asyncHandler } from '../middleware/error.middleware.js';
import { sendSuccess } from '../utils/response.js';
import * as reconciliationService from '../services/reconciliation.service.js';

export const summary = asyncHandler(async (req, res) => {
  const data = await reconciliationService.getReconciliation(req.auth, req.query);
  return sendSuccess(res, {
    message: 'Payment reconciliation loaded',
    data,
  });
});

export const run = asyncHandler(async (req, res) => {
  const data = await reconciliationService.runReconciliation(req.auth, req.query, req);
  return sendSuccess(res, {
    message: 'Payment reconciliation completed',
    data,
  });
});

export default {
  summary,
  run,
};
