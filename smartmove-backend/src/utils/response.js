export class AppError extends Error {
  constructor(message, statusCode = 500, { details = null, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, AppError);
    }
  }
}

export function serialize(value) {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'bigint') {
    return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value.toString();
  }

  if (value instanceof Date) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(serialize);
  }

  if (typeof value === 'object') {
    if (typeof value.toNumber === 'function' && value.constructor?.name === 'Decimal') {
      return Number(value.toString());
    }

    const output = {};
    for (const [key, item] of Object.entries(value)) {
      output[key] = serialize(item);
    }
    return output;
  }

  return value;
}

export function sendSuccess(
  res,
  { statusCode = 200, message = 'Request successful', data = {} } = {},
) {
  return res.status(statusCode).json({
    success: true,
    message,
    data: serialize(data),
  });
}

export function sendError(
  res,
  { statusCode = 500, message = 'Something went wrong', data = null, errors = null } = {},
) {
  const body = {
    success: false,
    message,
    data,
  };

  if (errors) {
    body.errors = errors;
  }

  return res.status(statusCode).json(body);
}

export default {
  AppError,
  sendSuccess,
  sendError,
};
