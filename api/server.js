require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth');
const membersRoutes = require('./routes/members');
const { ApiError, asyncHandler, errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { assertSupabaseEnv, getSupabaseConfigStatus, testSupabaseConnection } = require('./config/supabase');

const app = express();
const port = Number(process.env.PORT) || 3000;

const requiredEnv = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'ADMIN_PASSWORD_HASH',
  'JWT_SECRET'
];

const getEnvironmentStatus = () => {
  const missing = requiredEnv.filter((name) => !String(process.env[name] || '').trim());
  const supabaseStatus = getSupabaseConfigStatus();
  const adminAuthConfigured = Boolean(
    String(process.env.ADMIN_PASSWORD_HASH || '').trim() &&
    String(process.env.JWT_SECRET || '').trim()
  );

  return {
    ok: missing.length === 0 && supabaseStatus.ok,
    supabaseConfigured: supabaseStatus.ok,
    adminAuthConfigured,
    missing,
    invalid: supabaseStatus.invalid
  };
};

const validateEnvironment = () => {
  const status = getEnvironmentStatus();

  if (status.missing.length > 0) {
    throw new Error(`Missing required environment variables: ${status.missing.join(', ')}`);
  }

  assertSupabaseEnv();
};

const normalizeOrigin = (origin) => String(origin || '').trim().replace(/\/+$/, '');

const parseAllowedOrigins = () => {
  const configured = process.env.ALLOWED_ORIGINS || '';
  return configured
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);
};

const isOriginAllowed = (origin, allowedList) => {
  const normalized = normalizeOrigin(origin);

  return allowedList.some((pattern) => {
    if (pattern === normalized) {
      return true;
    }

    // Support wildcard subdomain entries such as https://*.pentaminds.in
    const wildcardMatch = pattern.match(/^(https?:\/\/)\*\.(.+)$/i);
    if (!wildcardMatch) {
      return false;
    }

    try {
      const parsed = new URL(normalized);
      const baseHost = wildcardMatch[2].toLowerCase();
      return (
        `${parsed.protocol}//` === wildcardMatch[1].toLowerCase() &&
        (parsed.hostname.toLowerCase() === baseHost || parsed.hostname.toLowerCase().endsWith(`.${baseHost}`))
      );
    } catch {
      return false;
    }
  });
};

const allowedOrigins = parseAllowedOrigins();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0) {
      callback(null, true);
      return;
    }

    if (isOriginAllowed(origin, allowedOrigins)) {
      callback(null, true);
      return;
    }

    callback(new ApiError(403, 'CORS_ORIGIN_DENIED', `Origin is not allowed by CORS: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type']
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please try again later.'
    }
  }
}));

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'penta-minds-api',
    health: '/api/health'
  });
});

app.get('/api/cors-test', (req, res) => {
  res.json({
    origin: req.headers.origin || null,
    allowedOrigins
  });
});

app.get('/api/health', asyncHandler(async (req, res) => {
  const envStatus = getEnvironmentStatus();
  const checkDb = req.query.db === '1' || req.query.check === 'db';

  if (!checkDb) {
    res.status(200).json({
      status: envStatus.ok ? 'ok' : (envStatus.supabaseConfigured ? 'partial' : 'degraded'),
      timestamp: new Date().toISOString(),
      configured: envStatus.ok,
      supabaseConfigured: envStatus.supabaseConfigured,
      adminAuthConfigured: envStatus.adminAuthConfigured
    });
    return;
  }

  if (!envStatus.supabaseConfigured) {
    res.status(503).json({
      status: 'misconfigured',
      timestamp: new Date().toISOString(),
      configured: false,
      supabaseConfigured: false,
      adminAuthConfigured: envStatus.adminAuthConfigured
    });
    return;
  }

  await testSupabaseConnection();

  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    configured: envStatus.ok,
    supabaseConfigured: true,
    adminAuthConfigured: envStatus.adminAuthConfigured,
    database: 'connected'
  });
}));

app.use('/api/admin', authRoutes);
app.use('/api/team-members', membersRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

const startServer = async () => {
  validateEnvironment();
  await testSupabaseConnection();

  app.listen(port, () => {
    console.log(`Penta Minds API listening on port ${port}`);
  });
};

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Failed to start Penta Minds API:', error.message);
    process.exit(1);
  });
}

module.exports = app;
