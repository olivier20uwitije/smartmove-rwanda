import { asyncHandler } from '../middleware/error.middleware.js';
import { sendSuccess } from '../utils/response.js';
import { uploadedFileUrl } from '../middleware/upload.middleware.js';
import * as busService from '../services/bus.service.js';

function uploadedFiles(req) {
  return {
    photoUrl: uploadedFileUrl(req, 'photo'),
    documentUrl: uploadedFileUrl(req, 'document'),
  };
}

export const getBus = asyncHandler(async (req, res) => {
  const bus = await busService.getBus(req.auth, req.params.id);

  return sendSuccess(res, {
    message: 'Bus loaded',
    data: bus,
  });
});

export const createBus = asyncHandler(async (req, res) => {
  const bus = await busService.createBus(req.auth, req.body, req, uploadedFiles(req));

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Bus registered successfully and submitted for verification',
    data: bus,
  });
});

export const updateBus = asyncHandler(async (req, res) => {
  const bus = await busService.updateBus(req.auth, req.params.id, req.body, req, uploadedFiles(req));

  return sendSuccess(res, {
    message: 'Bus details updated successfully',
    data: bus,
  });
});

export const updateBusStatus = asyncHandler(async (req, res) => {
  const bus = await busService.updateBusStatus(req.auth, req.params.id, req.body.status, req);

  return sendSuccess(res, {
    message: 'Bus status updated successfully',
    data: bus,
  });
});

export const verifyBus = asyncHandler(async (req, res) => {
  const bus = await busService.verifyBus(
    req.auth,
    req.params.id,
    req.body.verificationStatus,
    req.body.notes,
    req,
  );

  return sendSuccess(res, {
    message:
      req.body.verificationStatus === 'VERIFIED'
        ? 'Bus verified successfully'
        : req.body.verificationStatus === 'REJECTED'
          ? 'Bus registration rejected'
          : 'Bus verification reset to pending',
    data: bus,
  });
});

export default {
  getBus,
  createBus,
  updateBus,
  updateBusStatus,
  verifyBus,
};
