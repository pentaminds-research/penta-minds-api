const { getSupabaseClient } = require('../config/supabase');
const { ApiError } = require('../middleware/errorHandler');

const memberColumns = [
  'id',
  'member_slug',
  'member_name',
  'role',
  'image_url',
  'linkedin_url',
  'initials',
  'team_type',
  'is_associate',
  'display_order',
  'created_at',
  'updated_at'
].join(',');

const parseDisplayOrder = (value) => {
  if (value === null || value === undefined) {
    return Number.POSITIVE_INFINITY;
  }

  const trimmed = String(value).trim();
  if (!trimmed || trimmed.toUpperCase() === 'NULL') {
    return Number.POSITIVE_INFINITY;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
};

const sortMembers = (members) => [...members].sort((a, b) => {
  const orderDiff = parseDisplayOrder(a.display_order) - parseDisplayOrder(b.display_order);
  if (orderDiff !== 0) {
    return orderDiff;
  }

  return String(a.member_name || '').localeCompare(String(b.member_name || ''));
});

const mapSupabaseError = (operation, error) => {
  if (!error) {
    return;
  }

  const message = String(error.message || 'Unknown Supabase error.');
  const isNetworkFailure = /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|network/i.test(message);
  const statusCode = isNetworkFailure ? 503 : 500;
  const code = isNetworkFailure ? 'SUPABASE_UNREACHABLE' : 'SUPABASE_ERROR';

  throw new ApiError(
    statusCode,
    code,
    `${operation} failed: ${message}`,
    {
      supabaseCode: error.code || null,
      hint: error.hint || null,
      details: error.details || null,
      message
    }
  );
};

const getAllMembers = async ({ teamType = null, includeUnassigned = false } = {}) => {
  const supabase = getSupabaseClient();
  let query = supabase
    .from('team_members')
    .select(memberColumns);

  if (teamType) {
    query = query.eq('team_type', teamType);
  } else if (!includeUnassigned) {
    query = query.not('team_type', 'is', null);
  }

  const { data, error } = await query
    .order('display_order', { ascending: true })
    .order('member_name', { ascending: true });

  mapSupabaseError('Fetching team members', error);

  return sortMembers(data || []);
};

const getMemberBySlug = async (slug) => {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('team_members')
    .select(memberColumns)
    .eq('member_slug', slug)
    .maybeSingle();

  mapSupabaseError('Fetching team member', error);

  return data;
};

const clearMemberImage = async (slug) => {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('team_members')
    .update({
      image_url: null,
      updated_at: new Date().toISOString()
    })
    .eq('member_slug', slug)
    .select(memberColumns)
    .maybeSingle();

  mapSupabaseError('Clearing member image', error);

  return data;
};

module.exports = {
  getAllMembers,
  getMemberBySlug,
  clearMemberImage
};
