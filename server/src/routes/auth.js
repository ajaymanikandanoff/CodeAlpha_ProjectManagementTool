import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { body } from 'express-validator';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { WorkspaceInvite } from '../models/WorkspaceInvite.js';
import { env } from '../config/env.js';
import { asyncHandler, validate } from '../middleware/errorHandler.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { provisionSampleWorkspaceForUser } from '../utils/seed.js';
import { verifyFirebaseIdToken } from '../utils/googleAuth.js';
import { sendPasswordResetOtp } from '../utils/email.js';

const router = Router();

const AVATAR_COLORS = ['#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];

const authLimiter = env.nodeEnv === 'test'
  ? (_req, _res, next) => next()
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 30,
      standardHeaders: true,
      legacyHeaders: false,
      message: { message: 'Too many authentication attempts. Please wait and try again.' },
    });

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
  };
}

function setAuthCookie(res, token) {
  res.cookie('strata_token', token, {
    ...cookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

router.post(
  '/register',
  authLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2–80 characters'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6, max: 72 }).withMessage('Password must be 6–72 characters'),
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

    // Auto-accept any pending workspace invites matching this email
    const pendingInvites = await WorkspaceInvite.find({
      email,
      expiresAt: { $gt: new Date() },
    });
    for (const inv of pendingInvites) {
      await Workspace.updateOne(
        { _id: inv.workspace, 'members.user': { $ne: user._id } },
        { $push: { members: { user: user._id, role: inv.role } } }
      );
      await inv.deleteOne();
    }

    await provisionSampleWorkspaceForUser(user);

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
  authLimiter,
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

    await provisionSampleWorkspaceForUser(user);

    const token = signToken(user._id);
    setAuthCookie(res, token);

    res.json({
      token,
      user: user.toSafeJSON(),
    });
  })
);

router.get('/google/config', (_req, res) => {
  res.json({
    enabled: Boolean(env.firebaseProjectId),
    projectId: env.firebaseProjectId || null,
  });
});

router.post(
  '/google',
  authLimiter,
  [body('idToken').isString().isLength({ min: 20 }).withMessage('Firebase ID token is required')],
  validate,
  asyncHandler(async (req, res) => {
    const { idToken } = req.body;
    const profile = await verifyFirebaseIdToken(idToken, env.firebaseProjectId);

    let user = await User.findOne({ $or: [{ googleId: profile.uid }, { email: profile.email }] });
    if (user) {
      let dirty = false;
      if (!user.googleId) {
        user.googleId = profile.uid;
        dirty = true;
      }
      if (!user.avatarUrl && profile.picture) {
        user.avatarUrl = profile.picture;
        dirty = true;
      }
      if (dirty) await user.save();
    } else {
      const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      user = await User.create({
        name: profile.name,
        email: profile.email,
        googleId: profile.uid,
        authProvider: 'google',
        avatarColor,
        avatarUrl: profile.picture,
      });

      const pendingInvites = await WorkspaceInvite.find({
        email: profile.email,
        expiresAt: { $gt: new Date() },
      });
      for (const inv of pendingInvites) {
        await Workspace.updateOne(
          { _id: inv.workspace, 'members.user': { $ne: user._id } },
          { $push: { members: { user: user._id, role: inv.role } } }
        );
        await inv.deleteOne();
      }
    }

    await provisionSampleWorkspaceForUser(user);

    const token = signToken(user._id);
    setAuthCookie(res, token);
    res.json({
      token,
      user: user.toSafeJSON(),
    });
  })
);

function timingSafeEqualHex(a, b) {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

router.post(
  '/forgot-password',
  authLimiter,
  [body('email').isEmail().normalizeEmail().withMessage('Valid email is required')],
  validate,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email).toLowerCase().trim();
    const { host, user: smtpUser, pass } = env.smtp;
    const smtpConfigured = Boolean(host && smtpUser && pass);

    if (!smtpConfigured && env.nodeEnv !== 'test') {
      return res.status(503).json({
        message: 'Email service is not configured. Add SMTP_HOST, SMTP_USER, and SMTP_PASS in server/.env to send OTP emails.',
      });
    }

    const user = await User.findOne({ email });

    if (user) {
      const otp = String(crypto.randomInt(100000, 1000000));
      user.resetOtpHash = crypto.createHash('sha256').update(otp).digest('hex');
      user.resetOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
      user.resetOtpAttempts = 0;
      user.resetTokenHash = undefined;
      user.resetTokenExpires = undefined;
      await user.save();

      if (smtpConfigured) {
        const sent = await sendPasswordResetOtp(user.email, otp);
        if (!sent && env.nodeEnv !== 'test') {
          return res.status(502).json({ message: 'Failed to send OTP email. Please check your SMTP credentials.' });
        }
      }
    }

    res.json({
      message: 'If an account matches that email, a 6-digit OTP has been sent to your inbox.',
    });
  })
);

router.post(
  '/verify-otp',
  authLimiter,
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('otp').trim().matches(/^\d{6}$/).withMessage('OTP must be a 6-digit code'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email).toLowerCase().trim();
    const otp = String(req.body.otp).trim();
    const user = await User.findOne({ email }).select(
      '+resetOtpHash +resetOtpExpires +resetOtpAttempts +resetTokenHash +resetTokenExpires'
    );

    if (!user || !user.resetOtpHash || !user.resetOtpExpires || user.resetOtpExpires <= new Date()) {
      return res.status(400).json({ message: 'OTP is invalid or has expired' });
    }

    if ((user.resetOtpAttempts || 0) >= 5) {
      return res.status(429).json({ message: 'Too many invalid OTP attempts. Please request a new OTP.' });
    }

    const candidateHash = crypto.createHash('sha256').update(otp).digest('hex');
    if (!timingSafeEqualHex(candidateHash, user.resetOtpHash)) {
      user.resetOtpAttempts = (user.resetOtpAttempts || 0) + 1;
      await user.save();
      return res.status(400).json({ message: 'Incorrect OTP code' });
    }

    const resetToken = crypto.randomBytes(24).toString('hex');
    user.resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.resetTokenExpires = new Date(Date.now() + 15 * 60 * 1000);
    user.resetOtpHash = undefined;
    user.resetOtpExpires = undefined;
    user.resetOtpAttempts = 0;
    await user.save();

    res.json({
      verified: true,
      resetToken,
      message: 'OTP verified. You can now set a new password.',
    });
  })
);

router.post(
  '/reset-password',
  authLimiter,
  [
    body('token').optional().isString().isLength({ min: 16 }),
    body('email').optional().isEmail().normalizeEmail(),
    body('otp').optional().trim().matches(/^\d{6}$/),
    body('newPassword').isLength({ min: 6, max: 72 }).withMessage('New password must be 6–72 characters'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { token, email, otp, newPassword } = req.body;
    let user = null;

    if (token) {
      const tokenHash = crypto.createHash('sha256').update(String(token)).digest('hex');
      user = await User.findOne({
        resetTokenHash: tokenHash,
        resetTokenExpires: { $gt: new Date() },
      }).select('+password +resetTokenHash +resetTokenExpires +resetOtpHash +resetOtpExpires +resetOtpAttempts');
    } else if (email && otp) {
      const candidate = await User.findOne({ email: String(email).toLowerCase().trim() }).select(
        '+password +resetTokenHash +resetTokenExpires +resetOtpHash +resetOtpExpires +resetOtpAttempts'
      );
      if (
        candidate &&
        candidate.resetOtpHash &&
        candidate.resetOtpExpires &&
        candidate.resetOtpExpires > new Date() &&
        (candidate.resetOtpAttempts || 0) < 5
      ) {
        const otpHash = crypto.createHash('sha256').update(String(otp).trim()).digest('hex');
        if (timingSafeEqualHex(otpHash, candidate.resetOtpHash)) {
          user = candidate;
        } else {
          candidate.resetOtpAttempts = (candidate.resetOtpAttempts || 0) + 1;
          await candidate.save();
        }
      }
    }

    if (!user) {
      return res.status(400).json({ message: 'Reset token or OTP is invalid or has expired' });
    }

    user.password = newPassword;
    user.resetTokenHash = undefined;
    user.resetTokenExpires = undefined;
    user.resetOtpHash = undefined;
    user.resetOtpExpires = undefined;
    user.resetOtpAttempts = 0;
    await user.save();

    res.json({ message: 'Password updated successfully. You can now sign in.' });
  })
);

router.post('/logout', (_req, res) => {
  res.clearCookie('strata_token', cookieOptions());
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
    body('avatarColor').optional().matches(/^#[0-9a-fA-F]{6}$/).withMessage('Invalid color hex'),
    body('notificationPrefs').optional().isObject(),
    body('notificationPrefs.taskAssigned').optional().isBoolean(),
    body('notificationPrefs.comments').optional().isBoolean(),
    body('notificationPrefs.deadlines').optional().isBoolean(),
    body('notificationPrefs.statusChanges').optional().isBoolean(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const allowed = ['name', 'jobTitle', 'bio', 'avatarColor'];
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        req.user[field] = req.body[field];
      }
    }
    if (req.body.notificationPrefs) {
      const prefs = req.body.notificationPrefs;
      for (const key of ['taskAssigned', 'comments', 'deadlines', 'statusChanges']) {
        if (typeof prefs[key] === 'boolean') {
          req.user.notificationPrefs[key] = prefs[key];
        }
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
    body('newPassword').isLength({ min: 6, max: 72 }).withMessage('New password must be 6–72 characters'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).select('+password');
    if (!user.password) {
      return res.status(400).json({ message: 'This account uses Google Sign-In and has no local password set' });
    }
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
