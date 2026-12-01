import { validationResult } from 'express-validator';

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
  if (err.message?.includes('Unsupported file type') || err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: err.message || 'File too large (max 10 MB)' });
  }
  const status = err.status || 500;
  res.status(status).json({
    message: err.message || 'Internal server error',
  });
}
