const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();
const sha256Pattern = /^[a-f0-9]{64}$/i;

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'LOGIN_RATE_LIMITED',
      message: 'Too many login attempts. Please try again later.'
    }
  }
});

const hashPassword = (password) => crypto
  .createHash('sha256')
  .update(password, 'utf8')
  .digest('hex');

const timingSafeHexCompare = (actual, expected) => {
  if (!sha256Pattern.test(actual) || !sha256Pattern.test(expected)) {
    return false;
  }

  const actualBuffer = Buffer.from(actual, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  return crypto.timingSafeEqual(actualBuffer, expectedBuffer);
};

router.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const { password } = req.body || {};

  if (typeof password !== 'string' || password.length === 0) {
    throw new ApiError(400, 'PASSWORD_REQUIRED', 'Password is required.');
  }

  const expectedHash = String(process.env.ADMIN_PASSWORD_HASH || '').trim();
  const jwtSecret = String(process.env.JWT_SECRET || '').trim();

  if (!sha256Pattern.test(expectedHash) || !jwtSecret) {
    throw new ApiError(500, 'CONFIG_ERROR', 'Admin authentication environment variables are missing or invalid.');
  }

  const passwordHash = hashPassword(password);
  const isValidPassword = timingSafeHexCompare(passwordHash, expectedHash);

  if (!isValidPassword) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid admin credentials.');
  }

  const expiresIn = String(process.env.JWT_EXPIRES_IN || '24h').trim();

  const token = jwt.sign({
    role: 'admin'
  }, jwtSecret, {
    expiresIn,
    issuer: 'penta-minds-api',
    audience: 'penta-minds-admin'
  });

  res.status(200).json({
    success: true,
    data: {
      token,
      token_type: 'Bearer',
      expires_in: expiresIn
    }
  });
}));

module.exports = router;
