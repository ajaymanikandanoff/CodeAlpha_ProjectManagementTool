import { Router } from 'express';
import { body } from 'express-validator';
import { Workspace } from '../models/Workspace.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { Activity } from '../models/Activity.js';
import { User } from '../models/User.js';
import { asyncHandler, validate } from '../middleware/errorHandler.js';
import { requireAuth, requireWorkspaceRole } from '../middleware/auth.js';
import { createNotification, emitWorkspaceEvent, recordActivity } from '../utils/realtime.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const workspaces = await Workspace.find({ 'members.user': req.user._id })
      .populate('members.user', 'name email jobTitle avatarColor avatarUrl')
      .sort({ createdAt: 1 });

    const enriched = await Promise.all(
      workspaces.map(async (ws) => {
        const [projectCount, taskCount] = await Promise.all([
          Project.countDocuments({ workspace: ws._id }),
          Task.countDocuments({ workspace: ws._id }),
        ]);
        const myMembership = ws.members.find(
          (m) => String(m.user?._id || m.user) === String(req.user._id)
        );
        return {
          ...ws.toObject(),
          projectCount,
          taskCount,
          myRole: myMembership?.role || 'member',
        };
      })
    );

    res.json({ workspaces: enriched });
  })
);

router.post(
  '/',
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Workspace name must be 2–80 characters'),
    body('description').optional().trim().isLength({ max: 400 }),
    body('color').optional().isString(),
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
    body('color').optional().isString(),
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

router.delete(
  '/:workspaceId',
  requireWorkspaceRole(['owner']),
  asyncHandler(async (req, res) => {
    const wsId = req.workspace._id;
    await Promise.all([
      Task.deleteMany({ workspace: wsId }),
      Project.deleteMany({ workspace: wsId }),
      Comment.deleteMany({ workspace: wsId }),
      Activity.deleteMany({ workspace: wsId }),
      Workspace.deleteOne({ _id: wsId }),
    ]);
    emitWorkspaceEvent(wsId, 'workspace:deleted', { workspaceId: wsId });
    res.json({ message: 'Workspace deleted successfully' });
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
      return res.status(404).json({
        message: 'No user found with that email. Ask them to register first.',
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
      link: `/workspaces/${req.workspace._id}`,
    });

    emitWorkspaceEvent(req.workspace._id, 'member:added', updated.members);
    res.status(201).json({ members: updated.members });
  })
);

router.patch(
  '/:workspaceId/members/:userId',
  requireWorkspaceRole(['owner', 'admin']),
  [body('role').isIn(['admin', 'member', 'viewer']).withMessage('Invalid role')],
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

    req.workspace.members = req.workspace.members.filter(
      (m) => String(m.user?._id || m.user) !== req.params.userId
    );
    await req.workspace.save();

    const updated = await Workspace.findById(req.workspace._id).populate(
      'members.user',
      'name email jobTitle avatarColor avatarUrl'
    );

    emitWorkspaceEvent(req.workspace._id, 'member:removed', updated.members);
    res.json({ members: updated.members });
  })
);

router.get(
  '/:workspaceId/analytics',
  requireWorkspaceRole(['owner', 'admin', 'member', 'viewer']),
  asyncHandler(async (req, res) => {
    const wsId = req.workspace._id;
    const [projects, tasks] = await Promise.all([
      Project.find({ workspace: wsId }).lean(),
      Task.find({ workspace: wsId })
        .populate('assignee', 'name email avatarColor avatarUrl')
        .populate('project', 'name key color')
        .lean(),
    ]);

    const now = new Date();
    const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    const statusCounts = { todo: 0, in_progress: 0, review: 0, completed: 0 };
    const priorityCounts = { low: 0, medium: 0, high: 0, urgent: 0 };
    let overdueCount = 0;
    let dueSoonCount = 0;

    for (const t of tasks) {
      if (statusCounts[t.status] !== undefined) statusCounts[t.status] += 1;
      if (priorityCounts[t.priority] !== undefined) priorityCounts[t.priority] += 1;
      if (t.deadline && t.status !== 'completed') {
        const d = new Date(t.deadline);
        if (d < now) overdueCount += 1;
        else if (d <= inThreeDays) dueSoonCount += 1;
      }
    }

    const totalTasks = tasks.length;
    const completionRate = totalTasks > 0 ? Math.round((statusCounts.completed / totalTasks) * 100) : 0;

    // Build 7-day velocity series
    const velocity = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
      const dateStr = d.toISOString().slice(0, 10);
      const created = tasks.filter((t) => new Date(t.createdAt).toISOString().slice(0, 10) === dateStr).length;
      const completed = tasks.filter(
        (t) => t.completedAt && new Date(t.completedAt).toISOString().slice(0, 10) === dateStr
      ).length;
      velocity.push({ day: dayLabel, created, completed });
    }

    const memberWorkload = req.workspace.members.map((m) => {
      const uid = String(m.user?._id || m.user);
      const assigned = tasks.filter((t) => String(t.assignee?._id || t.assignee) === uid);
      return {
        user: m.user,
        role: m.role,
        assignedCount: assigned.length,
        completedCount: assigned.filter((t) => t.status === 'completed').length,
        inProgressCount: assigned.filter((t) => t.status === 'in_progress').length,
      };
    });

    const upcomingDeadlines = tasks
      .filter((t) => t.deadline && t.status !== 'completed')
      .sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
      .slice(0, 6);

    const projectStats = projects.map((p) => {
      const pTasks = tasks.filter((t) => String(t.project?._id || t.project) === String(p._id));
      const done = pTasks.filter((t) => t.status === 'completed').length;
      return {
        _id: p._id,
        name: p.name,
        key: p.key,
        color: p.color,
        status: p.status,
        total: pTasks.length,
        completed: done,
        progress: pTasks.length > 0 ? Math.round((done / pTasks.length) * 100) : 0,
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
        overdueCount,
        dueSoonCount,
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
    if (req.query.targetType) filter.targetType = req.query.targetType;
    if (req.query.projectId) filter.project = req.query.projectId;

    const activities = await Activity.find(filter)
      .populate('actor', 'name email avatarColor avatarUrl')
      .populate('project', 'name key color')
      .sort({ createdAt: -1 })
      .limit(Number(req.query.limit) || 60);

    res.json({ activities });
  })
);

export default router;
