import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { isProduction } from '../config/env.js';
import { AppError } from '../utils/response.js';
import { logger } from '../utils/logger.js';

const PRISMA_STATUS_MAP = {
  P1001: { statusCode: 503, message: 'Database is unavailable' },
  P1002: { statusCode: 503, message: 'Database connection timed out' },
  P1017: { statusCode: 503, message: 'Database connection was closed' },
  P2002: { statusCode: 409, message: 'A record with this value already exists' },
  P2003: { statusCode: 400, message: 'Invalid related record reference' },
  P2025: { statusCode: 404, message: 'The requested record was not found' },
};

export function asyncHandler(handler) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let statusCode = error.statusCode || error.status || 500;
  let message = error.message || 'Internal server error';
  let errors = error.details || null;
  let isOperational = error.isOperational === true;

  if (error instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed';
    isOperational = true;
    errors = error.issues.map((issue) => ({
      field: issue.path.join('.') || null,
      message: issue.message,
    }));
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON payload';
    isOperational = true;
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request payload is too large';
    isOperational = true;
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const mapped = PRISMA_STATUS_MAP[error.code];
    statusCode = mapped?.statusCode ?? 500;
    message = mapped?.message ?? 'Database request failed';
    isOperational = Boolean(mapped);
  } else if (error instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    message = 'Invalid database query';
    isOperational = true;
  } else if (error instanceof Prisma.PrismaClientInitializationError) {
    statusCode = 503;
    message = 'Database is unavailable';
    isOperational = true;
  }

  const logMeta = {
    method: req.method,
    url: req.originalUrl,
    statusCode,
    code: error.code,
    cause: error.cause?.message,
  };

  if (statusCode >= 500) {
    logger.error(error.message || 'Unhandled server error', logMeta);
  } else {
    logger.warn(error.message || 'Request error', logMeta);
  }

  const isServerError = statusCode >= 500;

  if (isProduction && isServerError && !isOperational) {
    message = 'Internal server error';
    errors = null;
  }

  const payload = {
    success: false,
    message,
    data: null,
  };

  if (errors) {
    payload.errors = errors;
  }

  if (!isProduction && isServerError && error.stack) {
    payload.stack = error.stack;
  }

  return res.status(statusCode).json(payload);
}

export default {
  asyncHandler,
  notFoundHandler,
  errorHandler,
};
