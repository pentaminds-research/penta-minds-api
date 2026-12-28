const { createClient } = require('@supabase/supabase-js');
const { ApiError } = require('../middleware/errorHandler');

let cachedClient = null;
let cachedSignature = '';

const stripWrappingQuotes = (value) => String(value || '')
  .trim()
  .replace(/^(['"])(.*)\1$/, '$2')
  .trim();

const getSupabaseEnv = () => ({
  url: stripWrappingQuotes(process.env.SUPABASE_URL),
  serviceRoleKey: stripWrappingQuotes(process.env.SUPABASE_SERVICE_ROLE_KEY)
});

const isValidHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const getSupabaseConfigStatus = () => {
  const { url, serviceRoleKey } = getSupabaseEnv();
  const missing = [];
  const invalid = [];

  if (!url) {
    missing.push('SUPABASE_URL');
  } else if (!isValidHttpUrl(url)) {
    invalid.push('SUPABASE_URL');
  }

  if (!serviceRoleKey) {
    missing.push('SUPABASE_SERVICE_ROLE_KEY');
  }

  return {
    ok: missing.length === 0 && invalid.length === 0,
    missing,
    invalid
  };
};

const assertSupabaseEnv = () => {
  const status = getSupabaseConfigStatus();

  if (status.missing.length > 0) {
    throw new ApiError(
      500,
      'SUPABASE_ENV_MISSING',
      `Missing Supabase environment variables: ${status.missing.join(', ')}`
    );
  }

  if (status.invalid.length > 0) {
    throw new ApiError(
      500,
      'SUPABASE_ENV_INVALID',
      `Invalid Supabase environment variables: ${status.invalid.join(', ')}`
    );
  }
};

const getSupabaseClient = () => {
  assertSupabaseEnv();

  const { url, serviceRoleKey } = getSupabaseEnv();
  const signature = `${url}::${serviceRoleKey}`;

  if (!cachedClient || cachedSignature !== signature) {
    cachedClient = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      },
      global: {
        headers: {
          'X-Client-Info': 'penta-minds-api'
        }
      }
    });
    cachedSignature = signature;
  }

  return cachedClient;
};

const testSupabaseConnection = async () => {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('team_members')
    .select('id', { count: 'exact', head: true });

  if (error) {
    throw new ApiError(
      503,
      'SUPABASE_CONNECTION_FAILED',
      `Supabase connection test failed: ${error.message}`,
      {
        code: error.code || null,
        hint: error.hint || null
      }
    );
  }

  return true;
};

module.exports = {
  getSupabaseClient,
  getSupabaseConfigStatus,
  assertSupabaseEnv,
  testSupabaseConnection
};
