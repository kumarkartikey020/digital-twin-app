const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const fileService = require('../services/fileService');
const fileModel = require('../models/fileModel');

const upload = asyncHandler(async function(req, res) {
  if (!req.file) {
    throw new ApiError(400, 'File is required.');
  }

  const isPublicTeamScope = (req.query && req.query.scope === 'team') || (req.body && req.body.scope === 'team');
  const uploaded = await fileService.uploadFile(req.file, req.user, {
    isPublicImage: isPublicTeamScope
  });
  res.status(201).json({
    file: uploaded
  });
});

const getPublicImage = asyncHandler(async function(req, res) {
  const record = await fileModel.findPublicById(req.params.id);
  if (!record || !record.is_public || !record.file_data || !record.content_type || !record.content_type.toLowerCase().startsWith('image/')) {
    throw new ApiError(404, 'Image not found.');
  }

  res.set({
    'Content-Type': record.content_type,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'cross-origin'
  });
  res.send(record.file_data);
});

const getById = asyncHandler(async function(req, res) {
  const record = await fileModel.findById(req.params.id);
  if (!record) {
    throw new ApiError(404, 'File not found.');
  }

  if (record.user_id && record.user_id.toString() !== req.user.id.toString() && req.user.role !== 'admin') {
    throw new ApiError(403, 'Access denied for this file.');
  }

  res.json({
    file: {
      id: record.id,
      url: record.url,
      contentType: record.content_type,
      sizeBytes: record.size_bytes,
      createdAt: record.created_at
    }
  });
});

module.exports = {
  upload,
  getPublicImage,
  getById
};
