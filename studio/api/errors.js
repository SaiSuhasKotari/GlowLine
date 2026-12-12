export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Promise rejection forwarding is explicit, so every async route uses the same error path.
export const asyncRoute = handler => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

export function notFound(req, res, next) {
  next(new ApiError(404, 'ROUTE_NOT_FOUND', `No route for ${req.method} ${req.path}.`));
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status = error.status || 500;
  let code = error.code || 'INTERNAL_ERROR';
  let message = error.message || 'Unexpected server error.';

  if (error.name === 'ZodError') {
    status = 400; code = 'VALIDATION_ERROR'; message = 'Please check the highlighted fields.';
  } else if (error.code === '23505' || error.code === 11000) {
    status = 409; code = 'RESOURCE_CONFLICT'; message = 'A resource with those details already exists.';
  } else if (error.type === 'entity.too.large') {
    status = 413; code = 'PAYLOAD_TOO_LARGE'; message = 'Request body is too large.';
  } else if (status >= 500 && !(error instanceof ApiError)) {
    // Keep stack traces and connection strings in server logs only.
    console.error({ requestId: req.requestId, error: error.message });
    status = 500; code = 'INTERNAL_ERROR'; message = 'The server could not complete the request.';
  }

  res.status(status).json({
    error: { code, message, requestId: req.requestId, ...(error.details ? { details: error.details } : {}) }
  });
}
