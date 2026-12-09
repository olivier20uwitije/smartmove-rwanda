import { asyncHandler } from '../middleware/error.middleware.js';
import { sendSuccess } from '../utils/response.js';
import * as intelligenceService from '../services/intelligence.service.js';

export const travel = asyncHandler(async (req, res) => {
  const data = await intelligenceService.getTravelIntelligence(req.auth, req.query);
  return sendSuccess(res, {
    message: 'Travel intelligence loaded',
    data,
  });
});

export const assistant = asyncHandler(async (req, res) => {
  const data = await intelligenceService.askTravelAssistant(req.auth, req.body);
  return sendSuccess(res, {
    message: 'Travel assistant replied',
    data,
  });
});

export default {
  travel,
  assistant,
};
