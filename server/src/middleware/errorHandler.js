import { validationResult } from 'express-validator';
import { env } from '../config/env.js';

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export function validate(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    return res.status(400).json({
      message: result.array()[0].msg,
      errors: result.array(),
    });
  }
  next();
}

export function errorHandler(err, _req, res, _next) {
  if (err.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors)[0]?.message || 'Validation failed';
    return res.status(400).json({ message: firstMsg });
  }
  if (err.code === 11000) {
    return res.status(409).json({ message: 'Duplicate value already exists' });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid resource ID' });
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'File too large (max 10 MB)' });
  }
  if (err.message?.includes('Unsupported file type')) {
    return res.status(400).json({ message: err.message });
  }
  const status = err.status || 500;
  const message = status >= 500 && env.nodeEnv === 'production'
    ? 'Internal server error'
    : err.message || 'Internal server error';
  res.status(status).json({ message });
}
