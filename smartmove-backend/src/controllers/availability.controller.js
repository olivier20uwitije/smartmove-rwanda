import { asyncHandler } from '../middleware/error.middleware.js';
import { sendSuccess } from '../utils/response.js';
import * as availabilityService from '../services/availability.service.js';

export const trips = asyncHandler(async (req, res) => {
  const data = await availabilityService.listTripAvailability(req.auth, req.query);
  return sendSuccess(res, {
    message: 'Trip availability loaded',
    data,
  });
});

export const publicTrips = asyncHandler(async (req, res) => {
  const data = await availabilityService.listPublicTripAvailability(req.query);
  return sendSuccess(res, {
    message: 'Trips loaded',
    data,
  });
});

export default {
  trips,
  publicTrips,
};
