import crypto from 'node:crypto';
import { Router } from 'express';
import { body, param } from 'express-validator';
import { Workspace } from '../models/Workspace.js';
import { WorkspaceInvite } from '../models/WorkspaceInvite.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { Activity } from '../models/Activity.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { asyncHandler, validate } from '../middleware/errorHandler.js';
import { requireAuth, requireWorkspaceRole } from '../middleware/auth.js';
import { deleteAttachmentFiles } from '../middleware/upload.js';
import { escapeRegex } from '../middleware/sanitize.js';
import { createNotification, emitWorkspaceEvent, recordActivity } from '../utils/realtime.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const workspaces = await Workspace.find({ 'members.user': req.user._id })
      .populate('members.user', 'name email jobTitle avatarColor avatarUrl')
      .sort({ createdAt: 1 });

    const wsIds = workspaces.map((w) => w._id);
    const [projectAgg, taskAgg] = wsIds.length
      ? await Promise.all([
          Project.aggregate([
            { $match: { workspace: { $in: wsIds } } },
            { $group: { _id: '$workspace', count: { $sum: 1 } } },
          ]),
          Task.aggregate([
            { $match: { workspace: { $in: wsIds } } },
            { $group: { _id: '$workspace', count: { $sum: 1 } } },
          ]),
        ])
      : [[], []];

    const projectMap = new Map(projectAgg.map((r) => [String(r._id), r.count]));
    const taskMap = new Map(taskAgg.map((r) => [String(r._id), r.count]));

    const enriched = workspaces.map((ws) => {
      const myMembership = ws.members.find(
        (m) => String(m.user?._id || m.user) === String(req.user._id)
      );
      return {
        ...ws.toObject(),
        projectCount: projectMap.get(String(ws._id)) || 0,
        taskCount: taskMap.get(String(ws._id)) || 0,
        myRole: myMembership?.role || 'member',
      };
    });

    res.json({ workspaces: enriched });
  })
);

router.post(
  '/',
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Workspace name must be 2–80 characters'),
    body('description').optional().trim().isLength({ max: 400 }),
    body('color').optional().matches(/^#[0-9a-fA-F]{6}$/).withMessage('Invalid color hex'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { name, description, color } = req.body;
    const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'workspace';
    const workspace = await Workspace.create({
      name,
      slug: `${slugBase}-${Date.now().toString(36)}`,
      description: description || '',
      color: color || '#4F46E5',
      owner: req.user._id,
      members: [{ user: req.user._id, role: 'owner' }],
    });

    const populated = await Workspace.findById(workspace._id).populate(
      'members.user',
      'name email jobTitle avatarColor avatarUrl'
    );

    await recordActivity({
      workspace: workspace._id,
      actor: req.user._id,
      action: 'created workspace',
      targetType: 'workspace',
      targetTitle: workspace.name,
    });

    res.status(201).json({
      workspace: {
        ...populated.toObject(),
        projectCount: 0,
        taskCount: 0,
        myRole: 'owner',
      },
    });
  })
);

router.post(
  '/invites/:token/accept',
  asyncHandler(async (req, res) => {
    const invite = await WorkspaceInvite.findOne({
      token: String(req.params.token),
      expiresAt: { $gt: new Date() },
    });
    if (!invite) {
      return res.status(404).json({ message: 'Invitation link is invalid or expired' });
    }
    if (invite.email !== req.user.email.toLowerCase()) {
      return res.status(403).json({
        message: `This invitation was sent to ${invite.email}. Sign in with that email to accept.`,
      });
    }

    const workspace = await Workspace.findById(invite.workspace);
    if (!workspace) {
      await invite.deleteOne();
      return res.status(404).json({ message: 'Workspace no longer exists' });
    }

    const already = workspace.members.some(
      (m) => String(m.user) === String(req.user._id)
    );
    if (!already) {
      workspace.members.push({ user: req.user._id, role: invite.role });
      await workspace.save();
    }
    await invite.deleteOne();

    const updated = await Workspace.findById(workspace._id).populate(
      'members.user',
      'name email jobTitle avatarColor avatarUrl'
    );

    await recordActivity({
      workspace: workspace._id,
      actor: req.user._id,
      action: 'joined workspace via invite',
      targetType: 'member',
      targetTitle: req.user.name,
      details: `Role: ${invite.role}`,
    });

    emitWorkspaceEvent(workspace._id, 'member:added', updated.members);
    res.json({ workspaceId: workspace._id, role: invite.role });
  })
);

router.get(
  '/:workspaceId',
  requireWorkspaceRole(['owner', 'admin', 'member', 'viewer']),
  asyncHandler(async (req, res) => {
    const [projectCount, taskCount] = await Promise.all([
      Project.countDocuments({ workspace: req.workspace._id }),
      Task.countDocuments({ workspace: req.workspace._id }),
    ]);
    res.json({
      workspace: {
        ...req.workspace.toObject(),
        projectCount,
        taskCount,
        myRole: req.memberRole,
      },
    });
  })
);

router.patch(
  '/:workspaceId',
  requireWorkspaceRole(['owner', 'admin']),
  [
    body('name').optional().trim().isLength({ min: 2, max: 80 }),
    body('description').optional().trim().isLength({ max: 400 }),
    body('color').optional().matches(/^#[0-9a-fA-F]{6}$/).withMessage('Invalid color hex'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { name, description, color } = req.body;
    if (name !== undefined) req.workspace.name = name;
    if (description !== undefined) req.workspace.description = description;
    if (color !== undefined) req.workspace.color = color;
    await req.workspace.save();

    await recordActivity({
      workspace: req.workspace._id,
      actor: req.user._id,
      action: 'updated workspace',
      targetType: 'workspace',
      targetTitle: req.workspace.name,
    });

    emitWorkspaceEvent(req.workspace._id, 'workspace:updated', req.workspace);
    res.json({ workspace: req.workspace });
  })
);

router.post(
  '/:workspaceId/transfer-ownership',
  requireWorkspaceRole(['owner']),
  [body('newOwnerId').isMongoId().withMessage('Valid member ID is required')],
  validate,
  asyncHandler(async (req, res) => {
    const { newOwnerId } = req.body;
    if (String(newOwnerId) === String(req.user._id)) {
      return res.status(400).json({ message: 'You are already the workspace owner' });
    }
    const targetMember = req.workspace.members.find(
      (m) => String(m.user?._id || m.user) === String(newOwnerId)
    );
    if (!targetMember) {
      return res.status(404).json({ message: 'Target user is not a member of this workspace' });
    }
    const currentOwnerMember = req.workspace.members.find(
      (m) => String(m.user?._id || m.user) === String(req.user._id)
    );
    if (currentOwnerMember) currentOwnerMember.role = 'admin';
    targetMember.role = 'owner';
    req.workspace.owner = newOwnerId;
    await req.workspace.save();

    const updated = await Workspace.findById(req.workspace._id).populate(
      'members.user',
      'name email jobTitle avatarColor avatarUrl'
    );

    await recordActivity({
      workspace: req.workspace._id,
      actor: req.user._id,
      action: 'transferred ownership',
      targetType: 'workspace',
      targetTitle: req.workspace.name,
    });

    emitWorkspaceEvent(req.workspace._id, 'member:updated', updated.members);
    res.json({ workspace: updated, members: updated.members });
  })
);

router.delete(
  '/:workspaceId',
  requireWorkspaceRole(['owner']),
  asyncHandler(async (req, res) => {
    const wsId = req.workspace._id;
    const tasks = await Task.find({ workspace: wsId }).select('attachments').lean();
    const allAttachments = tasks.flatMap((t) => t.attachments || []);

    await Promise.all([
      Task.deleteMany({ workspace: wsId }),
      Project.deleteMany({ workspace: wsId }),
      Comment.deleteMany({ workspace: wsId }),
      Activity.deleteMany({ workspace: wsId }),
      Notification.deleteMany({ workspace: wsId }),
      WorkspaceInvite.deleteMany({ workspace: wsId }),
      Workspace.deleteOne({ _id: wsId }),
    ]);

    deleteAttachmentFiles(allAttachments);
    emitWorkspaceEvent(wsId, 'workspace:deleted', { workspaceId: wsId });
    res.json({ message: 'Workspace deleted successfully' });
  })
);

router.get(
  '/:workspaceId/invites',
  requireWorkspaceRole(['owner', 'admin']),
  asyncHandler(async (req, res) => {
    const invites = await WorkspaceInvite.find({
      workspace: req.workspace._id,
      expiresAt: { $gt: new Date() },
    })
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 });
    res.json({ invites });
  })
);

router.delete(
  '/:workspaceId/invites/:inviteId',
  requireWorkspaceRole(['owner', 'admin']),
  [param('inviteId').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const deleted = await WorkspaceInvite.findOneAndDelete({
      _id: req.params.inviteId,
      workspace: req.workspace._id,
    });
    if (!deleted) return res.status(404).json({ message: 'Invitation not found' });
    res.json({ message: 'Invitation revoked' });
  })
);

router.post(
  '/:workspaceId/members',
  requireWorkspaceRole(['owner', 'admin']),
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid member email is required'),
    body('role').optional().isIn(['admin', 'member', 'viewer']).withMessage('Invalid role'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { email, role = 'member' } = req.body;
    const invitee = await User.findOne({ email });

    if (!invitee) {
      // Create or refresh a pending invitation so unregistered teammates can join seamlessly
      const token = crypto.randomBytes(20).toString('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const invite = await WorkspaceInvite.findOneAndUpdate(
        { workspace: req.workspace._id, email },
        { role, token, invitedBy: req.user._id, expiresAt },
        { upsert: true, new: true }
      );
      return res.status(202).json({
        pending: true,
        invite,
        invitePath: `/invite/${invite.token}`,
        message: `Created pending invitation for ${email}. Share the invite link or they will join automatically when they register.`,
      });
    }

    const already = req.workspace.members.find(
      (m) => String(m.user?._id || m.user) === String(invitee._id)
    );
    if (already) {
      return res.status(409).json({ message: 'User is already a member of this workspace' });
    }

    req.workspace.members.push({ user: invitee._id, role });
    await req.workspace.save();
    await WorkspaceInvite.deleteMany({ workspace: req.workspace._id, email });

    const updated = await Workspace.findById(req.workspace._id).populate(
      'members.user',
      'name email jobTitle avatarColor avatarUrl'
    );

    await recordActivity({
      workspace: req.workspace._id,
      actor: req.user._id,
      action: 'invited member',
      targetType: 'member',
      targetTitle: invitee.name,
      details: `Role: ${role}`,
    });

    await createNotification({
      recipient: invitee._id,
      workspace: req.workspace._id,
      actor: req.user._id,
      type: 'workspace_invite',
      title: `Added to ${req.workspace.name}`,
      message: `${req.user.name} added you to "${req.workspace.name}" as ${role}.`,
      link: `/workspaces`,
    });

    emitWorkspaceEvent(req.workspace._id, 'member:added', updated.members);
    res.status(201).json({ members: updated.members });
  })
);

router.patch(
  '/:workspaceId/members/:userId',
  requireWorkspaceRole(['owner', 'admin']),
  [
    param('userId').isMongoId(),
    body('role').isIn(['admin', 'member', 'viewer']).withMessage('Invalid role'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const target = req.workspace.members.find(
      (m) => String(m.user?._id || m.user) === req.params.userId
    );
    if (!target) {
      return res.status(404).json({ message: 'Member not found' });
    }
    if (target.role === 'owner') {
      return res.status(403).json({ message: 'Cannot change the workspace owner role' });
    }

    target.role = req.body.role;
    await req.workspace.save();

    const updated = await Workspace.findById(req.workspace._id).populate(
      'members.user',
      'name email jobTitle avatarColor avatarUrl'
    );

    const targetName = target.user?.name || 'Member';
    await recordActivity({
      workspace: req.workspace._id,
      actor: req.user._id,
      action: 'updated member role',
      targetType: 'member',
      targetTitle: targetName,
      details: `New role: ${req.body.role}`,
    });

    await createNotification({
      recipient: req.params.userId,
      workspace: req.workspace._id,
      actor: req.user._id,
      type: 'role_updated',
      title: 'Workspace role updated',
      message: `Your role in ${req.workspace.name} was updated to ${req.body.role}.`,
      link: '/team',
    });

    emitWorkspaceEvent(req.workspace._id, 'member:updated', updated.members);
    res.json({ members: updated.members });
  })
);

router.delete(
  '/:workspaceId/members/:userId',
  requireWorkspaceRole(['owner', 'admin', 'member', 'viewer']),
  [param('userId').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const isSelf = String(req.user._id) === req.params.userId;
    if (!isSelf && !['owner', 'admin'].includes(req.memberRole)) {
      return res.status(403).json({ message: 'Only admins or owners can remove members' });
    }

    const target = req.workspace.members.find(
      (m) => String(m.user?._id || m.user) === req.params.userId
    );
    if (!target) {
      return res.status(404).json({ message: 'Member not found' });
    }
    if (target.role === 'owner') {
      return res.status(400).json({ message: 'Workspace owner cannot be removed' });
    }

    const targetName = target.user?.name || 'Member';
    req.workspace.members = req.workspace.members.filter(
      (m) => String(m.user?._id || m.user) !== req.params.userId
    );
    await req.workspace.save();

    // Unassign tasks and remove from project member lists
    await Promise.all([
      Task.updateMany(
        { workspace: req.workspace._id, assignee: req.params.userId },
        { $set: { assignee: null } }
      ),
      Project.updateMany(
        { workspace: req.workspace._id },
        { $pull: { members: req.params.userId } }
      ),
    ]);

    const updated = await Workspace.findById(req.workspace._id).populate(
      'members.user',
      'name email jobTitle avatarColor avatarUrl'
    );

    await recordActivity({
      workspace: req.workspace._id,
      actor: req.user._id,
      action: isSelf ? 'left workspace' : 'removed member',
      targetType: 'member',
      targetTitle: targetName,
    });

    emitWorkspaceEvent(req.workspace._id, 'member:removed', updated.members);
    res.json({ members: updated.members });
  })
);

router.get(
  '/:workspaceId/search',
  requireWorkspaceRole(['owner', 'admin', 'member', 'viewer']),
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) return res.json({ tasks: [], projects: [], members: [] });

    const regex = new RegExp(escapeRegex(q), 'i');
    const [tasks, projects] = await Promise.all([
      Task.find({
        workspace: req.workspace._id,
        $or: [{ title: regex }, { taskKey: regex }, { tags: regex }],
      })
        .select('_id taskKey title status priority project deadline')
        .populate('project', 'name key color')
        .limit(8)
        .lean(),
      Project.find({
        workspace: req.workspace._id,
        $or: [{ name: regex }, { key: regex }, { description: regex }],
      })
        .select('_id name key color status')
        .limit(5)
        .lean(),
    ]);

    const qLower = q.toLowerCase();
    const members = req.workspace.members
      .filter(
        (m) =>
          m.user?.name?.toLowerCase().includes(qLower) ||
          m.user?.email?.toLowerCase().includes(qLower) ||
          m.user?.jobTitle?.toLowerCase().includes(qLower)
      )
      .slice(0, 5);

    res.json({ tasks, projects, members });
  })
);

router.get(
  '/:workspaceId/analytics',
  requireWorkspaceRole(['owner', 'admin', 'member', 'viewer']),
  asyncHandler(async (req, res) => {
    const wsId = req.workspace._id;
    const daysParam = Number(req.query.days);
    const days = [7, 14, 30].includes(daysParam) ? daysParam : 7;
    const now = new Date();
    const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const windowStart = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
    windowStart.setUTCHours(0, 0, 0, 0);

    const [projects, [facet], upcomingDeadlines] = await Promise.all([
      Project.find({ workspace: wsId }).select('_id name key color status').lean(),
      Task.aggregate([
        { $match: { workspace: wsId } },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  total: { $sum: 1 },
                  overdueCount: {
                    $sum: {
                      $cond: [
                        { $and: [{ $ne: ['$deadline', null] }, { $ne: ['$status', 'completed'] }, { $lt: ['$deadline', now] }] },
                        1,
                        0,
                      ],
                    },
                  },
                  dueSoonCount: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $ne: ['$deadline', null] },
                            { $ne: ['$status', 'completed'] },
                            { $gte: ['$deadline', now] },
                            { $lte: ['$deadline', inThreeDays] },
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },
                },
              },
            ],
            byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
            byPriority: [{ $group: { _id: '$priority', count: { $sum: 1 } } }],
            byProject: [
              {
                $group: {
                  _id: '$project',
                  total: { $sum: 1 },
                  completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
                },
              },
            ],
            byAssignee: [
              { $match: { assignee: { $ne: null } } },
              {
                $group: {
                  _id: '$assignee',
                  assignedCount: { $sum: 1 },
                  completedCount: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
                  inProgressCount: { $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
                },
              },
            ],
            createdVelocity: [
              { $match: { createdAt: { $gte: windowStart } } },
              {
                $group: {
                  _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                  count: { $sum: 1 },
                },
              },
            ],
            completedVelocity: [
              { $match: { completedAt: { $gte: windowStart } } },
              {
                $group: {
                  _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } },
                  count: { $sum: 1 },
                },
              },
            ],
          },
        },
      ]),
      Task.find({ workspace: wsId, deadline: { $ne: null }, status: { $ne: 'completed' } })
        .select('_id taskKey title status priority deadline assignee project')
        .populate('assignee', 'name email avatarColor avatarUrl')
        .populate('project', 'name key color')
        .sort({ deadline: 1 })
        .limit(6)
        .lean(),
    ]);

    const totals = facet.totals[0] || { total: 0, overdueCount: 0, dueSoonCount: 0 };
    const statusCounts = { todo: 0, in_progress: 0, review: 0, completed: 0 };
    for (const s of facet.byStatus) {
      if (statusCounts[s._id] !== undefined) statusCounts[s._id] = s.count;
    }

    const priorityCounts = { low: 0, medium: 0, high: 0, urgent: 0 };
    for (const p of facet.byPriority) {
      if (priorityCounts[p._id] !== undefined) priorityCounts[p._id] = p.count;
    }

    const totalTasks = totals.total;
    const completionRate = totalTasks > 0 ? Math.round((statusCounts.completed / totalTasks) * 100) : 0;

    const createdMap = new Map(facet.createdVelocity.map((d) => [d._id, d.count]));
    const completedMap = new Map(facet.completedVelocity.map((d) => [d._id, d.count]));
    const velocity = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dayLabel = days <= 7
        ? d.toLocaleDateString('en-US', { weekday: 'short' })
        : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const dateStr = d.toISOString().slice(0, 10);
      velocity.push({
        day: dayLabel,
        created: createdMap.get(dateStr) || 0,
        completed: completedMap.get(dateStr) || 0,
      });
    }

    const workloadMap = new Map(facet.byAssignee.map((a) => [String(a._id), a]));
    const memberWorkload = req.workspace.members.map((m) => {
      const uid = String(m.user?._id || m.user);
      const stats = workloadMap.get(uid) || { assignedCount: 0, completedCount: 0, inProgressCount: 0 };
      return {
        user: m.user,
        role: m.role,
        assignedCount: stats.assignedCount,
        completedCount: stats.completedCount,
        inProgressCount: stats.inProgressCount,
      };
    });

    const projectAggMap = new Map(facet.byProject.map((p) => [String(p._id), p]));
    const projectStats = projects.map((p) => {
      const agg = projectAggMap.get(String(p._id)) || { total: 0, completed: 0 };
      return {
        _id: p._id,
        name: p.name,
        key: p.key,
        color: p.color,
        status: p.status,
        total: agg.total,
        completed: agg.completed,
        progress: agg.total > 0 ? Math.round((agg.completed / agg.total) * 100) : 0,
      };
    });

    res.json({
      summary: {
        totalProjects: projects.length,
        activeProjects: projects.filter((p) => p.status === 'active').length,
        totalTasks,
        completedTasks: statusCounts.completed,
        inProgressTasks: statusCounts.in_progress,
        reviewTasks: statusCounts.review,
        todoTasks: statusCounts.todo,
        overdueCount: totals.overdueCount,
        dueSoonCount: totals.dueSoonCount,
        completionRate,
        memberCount: req.workspace.members.length,
      },
      statusBreakdown: [
        { name: 'To Do', key: 'todo', value: statusCounts.todo, color: '#64748B' },
        { name: 'In Progress', key: 'in_progress', value: statusCounts.in_progress, color: '#4F46E5' },
        { name: 'Review', key: 'review', value: statusCounts.review, color: '#F59E0B' },
        { name: 'Completed', key: 'completed', value: statusCounts.completed, color: '#10B981' },
      ],
      priorityBreakdown: [
        { name: 'Low', value: priorityCounts.low, color: '#64748B' },
        { name: 'Medium', value: priorityCounts.medium, color: '#0EA5E9' },
        { name: 'High', value: priorityCounts.high, color: '#F59E0B' },
        { name: 'Urgent', value: priorityCounts.urgent, color: '#F43F5E' },
      ],
      velocity,
      memberWorkload,
      upcomingDeadlines,
      projectStats,
    });
  })
);

router.get(
  '/:workspaceId/activities',
  requireWorkspaceRole(['owner', 'admin', 'member', 'viewer']),
  asyncHandler(async (req, res) => {
    const filter = { workspace: req.workspace._id };
    if (typeof req.query.targetType === 'string' && req.query.targetType && req.query.targetType !== 'all') {
      filter.targetType = req.query.targetType;
    }
    if (typeof req.query.projectId === 'string' && req.query.projectId && req.query.projectId !== 'all') {
      filter.project = req.query.projectId;
    }

    const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 200);
    const activities = await Activity.find(filter)
      .populate('actor', 'name email avatarColor avatarUrl')
      .populate('project', 'name key color')
      .sort({ createdAt: -1 })
      .limit(limit);

    res.json({ activities });
  })
);

export default router;
