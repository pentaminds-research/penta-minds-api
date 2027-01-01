const express = require('express');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { requireAdmin } = require('../middleware/auth');

const {
  getAllMembers,
  getMemberBySlug,
  clearMemberImage
} = require('../services/supabaseService');

const router = express.Router();
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const allowedTeamTypes = new Set(['home', 'team']);

router.get('/', asyncHandler(async (req, res) => {
  const rawTeamType = typeof req.query.team_type === 'string'
    ? req.query.team_type.trim().toLowerCase()
    : '';

  if (rawTeamType && !allowedTeamTypes.has(rawTeamType)) {
    throw new ApiError(400, 'INVALID_TEAM_TYPE', 'team_type must be either "home" or "team".');
  }

  const includeUnassigned = req.query.include_unassigned === 'true';
  const members = await getAllMembers({
    teamType: rawTeamType || null,
    includeUnassigned
  });

  res.status(200).json({
    success: true,
    data: members
  });
}));

router.get('/:slug', asyncHandler(async (req, res) => {
  const { slug } = req.params;

  if (!slugPattern.test(slug)) {
    throw new ApiError(400, 'INVALID_SLUG', 'Member slug format is invalid.');
  }

  const member = await getMemberBySlug(slug);

  if (!member) {
    throw new ApiError(404, 'MEMBER_NOT_FOUND', 'Team member was not found.');
  }

  res.status(200).json({
    success: true,
    data: member
  });
}));

router.delete('/:slug/image', requireAdmin, asyncHandler(async (req, res) => {
  const { slug } = req.params;

  if (!slugPattern.test(slug)) {
    throw new ApiError(
      400,
      'INVALID_SLUG',
      'Member slug format is invalid.'
    );
  }

  const member = await getMemberBySlug(slug);

  if (!member) {
    throw new ApiError(
      404,
      'MEMBER_NOT_FOUND',
      'Team member was not found.'
    );
  }

  const updated = await clearMemberImage(slug);

  if (!updated) {
    throw new ApiError(
      404,
      'MEMBER_NOT_FOUND',
      'Team member was not found.'
    );
  }

  res.status(200).json({
    success: true,
    data: updated
  });
}));
module.exports = router;
