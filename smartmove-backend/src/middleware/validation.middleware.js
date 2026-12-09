import { AppError } from '../utils/response.js';

function isSchema(value) {
  return Boolean(value) && typeof value.safeParse === 'function';
}

export function validate(schemaOrMap, source = 'body') {
  // Supports both existing usage: validate(schema, 'body')
  // and object usage: validate({ body: schema, params: schema, query: schema })
  const isObjectMap =
    schemaOrMap &&
    typeof schemaOrMap === 'object' &&
    !isSchema(schemaOrMap) &&
    ['body', 'params', 'query'].some((key) => Object.prototype.hasOwnProperty.call(schemaOrMap, key));

  return function validationMiddleware(req, res, next) {
    if (isObjectMap) {
      req.validated = req.validated || {};
      for (const key of ['params', 'query', 'body']) {
        const schema = schemaOrMap[key];
        if (!schema) continue;
        const result = schema.safeParse(req[key]);
        if (!result.success) return next(result.error);
        req.validated[key] = result.data;
        if (key === 'body') req.body = result.data;
        if (key === 'params') req.params = result.data;
        if (key === 'query') req.query = result.data;
      }
      return next();
    }

    const result = schemaOrMap.safeParse(req[source]);

    if (!result.success) {
      return next(result.error);
    }

    req[source] = result.data;
    req.validated = { ...(req.validated || {}), [source]: result.data };
    return next();
  };
}

export function requireBodyField(...fields) {
  return function bodyFieldMiddleware(req, res, next) {
    const missing = fields.filter(
      (field) => req.body?.[field] === undefined || req.body?.[field] === null || req.body?.[field] === '',
    );

    if (missing.length > 0) {
      return next(new AppError(`Missing required field(s): ${missing.join(', ')}`, 400));
    }

    return next();
  };
}

export default { validate, requireBodyField };
