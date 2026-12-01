import { Router } from 'express';
import { body } from 'express-validator';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { asyncHandler, validate } from '../middleware/errorHandler.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { seedDemoData } from '../utils/seed.js';

const router = Router();

const AVATAR_COLORS = ['#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];

function setAuthCookie(res, token) {
  res.cookie('strata_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

router.post(
  '/register',
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2–80 characters'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('jobTitle').optional().trim().isLength({ max: 80 }),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { name, email, password, jobTitle } = req.body;
    const exists = await User.findOne({ email });
    if (exists) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const user = await User.create({
      name,
      email,
      password,
      jobTitle: jobTitle || 'Product Builder',
      avatarColor,
    });

    const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'team';
    await Workspace.create({
      name: `${name.split(' ')[0]}'s Workspace`,
      slug: `${slugBase}-${Date.now().toString(36)}`,
      description: 'Personal & team project hub',
      color: '#4F46E5',
      owner: user._id,
      members: [{ user: user._id, role: 'owner' }],
    });

    const token = signToken(user._id);
    setAuthCookie(res, token);

    res.status(201).json({
      token,
      user: user.toSafeJSON(),
    });
  })
);

router.post(
  '/login',
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = signToken(user._id);
    setAuthCookie(res, token);

    res.json({
      token,
      user: user.toSafeJSON(),
    });
  })
);

router.post(
  '/demo',
  asyncHandler(async (_req, res) => {
    const demoUser = await seedDemoData();
    const token = signToken(demoUser._id);
    setAuthCookie(res, token);
    res.json({
      token,
      user: demoUser.toSafeJSON(),
    });
  })
);

router.post('/logout', (_req, res) => {
  res.clearCookie('strata_token');
  res.json({ message: 'Logged out successfully' });
});

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user.toSafeJSON() });
  })
);

router.patch(
  '/profile',
  requireAuth,
  [
    body('name').optional().trim().isLength({ min: 2, max: 80 }),
    body('jobTitle').optional().trim().isLength({ max: 80 }),
    body('bio').optional().trim().isLength({ max: 300 }),
    body('avatarColor').optional().isString(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const allowed = ['name', 'jobTitle', 'bio', 'avatarColor', 'notificationPrefs'];
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        req.user[field] = req.body[field];
      }
    }
    await req.user.save();
    res.json({ user: req.user.toSafeJSON() });
  })
);

router.patch(
  '/password',
  requireAuth,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).select('+password');
    const valid = await user.comparePassword(req.body.currentPassword);
    if (!valid) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    user.password = req.body.newPassword;
    await user.save();
    res.json({ message: 'Password updated successfully' });
  })
);

export default router;
