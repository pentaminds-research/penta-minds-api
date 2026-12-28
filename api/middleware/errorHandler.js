class ApiError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

const notFoundHandler = (req, res, next) => {
  next(new ApiError(404, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`));
};

const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const isJsonParseError = error instanceof SyntaxError && error.type === 'entity.parse.failed';
  const statusCode = isJsonParseError ? 400 : (Number(error.statusCode) || 500);
  const code = isJsonParseError ? 'INVALID_JSON' : (error.code || 'INTERNAL_ERROR');
  const isProduction = process.env.NODE_ENV === 'production';
  const publicMessage = statusCode >= 500
    ? (isProduction ? 'Internal server error.' : (error.message || 'Internal server error.'))
    : (isJsonParseError ? 'Request body contains invalid JSON.' : error.message);

  const payload = {
    success: false,
    error: {
      code,
      message: publicMessage
    }
  };

  if (error.details && (statusCode < 500 || !isProduction)) {
    payload.error.details = error.details;
  }

  const logPayload = {
    code,
    message: error.message,
    details: error.details || undefined,
    method: req.method,
    path: req.originalUrl,
    statusCode
  };

  if (statusCode >= 500) {
    console.error('API error:', logPayload, error.stack);
  } else {
    console.warn('API validation/client error:', logPayload);
  }

  res.status(statusCode).json(payload);
};

module.exports = {
  ApiError,
  asyncHandler,
  notFoundHandler,
  errorHandler
};
