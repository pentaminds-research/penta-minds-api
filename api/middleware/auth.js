const jwt = require('jsonwebtoken');
const { ApiError } = require('./errorHandler');

const requireAdmin = (req, res, next) => {
  const jwtSecret = String(process.env.JWT_SECRET || '').trim();

  if (!jwtSecret) {
    next(new ApiError(500, 'CONFIG_ERROR', 'JWT_SECRET is not configured.'));
    return;
  }

  const authHeader = req.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : '';

  if (!token) {
    next(new ApiError(401, 'UNAUTHORIZED', 'Admin bearer token is required.'));
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret, {
      issuer: 'penta-minds-api',
      audience: 'penta-minds-admin'
    });

    if (payload.role !== 'admin') {
      next(new ApiError(403, 'FORBIDDEN', 'Admin access is required.'));
      return;
    }

    req.admin = payload;
    next();
  } catch (error) {
    next(new ApiError(401, 'INVALID_TOKEN', 'Admin token is invalid or expired.'));
  }
};

module.exports = {
  requireAdmin
};
