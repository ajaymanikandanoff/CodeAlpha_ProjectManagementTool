import { Router } from 'express';
import { body, param } from 'express-validator';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { asyncHandler, validate } from '../middleware/errorHandler.js';
import { getWorkspaceMembership, requireAuth, requireWorkspaceRole } from '../middleware/auth.js';
import { deleteAttachmentFiles } from '../middleware/upload.js';
import { escapeRegex } from '../middleware/sanitize.js';
import { emitWorkspaceEvent, recordActivity } from '../utils/realtime.js';

const router = Router();
router.use(requireAuth);

async function attachTaskProgress(projects) {
  if (!projects.length) return [];
  const projectIds = projects.map((p) => p._id);
  const agg = await Task.aggregate([
    { $match: { project: { $in: projectIds } } },
    {
      $group: {
        _id: '$project',
        totalTasks: { $sum: 1 },
        completedTasks: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      },
    },
  ]);
  const map = new Map(agg.map((item) => [String(item._id), item]));

  return projects.map((p) => {
    const stats = map.get(String(p._id)) || { totalTasks: 0, completedTasks: 0 };
    return {
      ...(p.toObject ? p.toObject() : p),
      totalTasks: stats.totalTasks,
      completedTasks: stats.completedTasks,
      progress: stats.totalTasks > 0 ? Math.round((stats.completedTasks / stats.totalTasks) * 100) : 0,
    };
  });
}

function filterWorkspaceMembers(workspace, candidateIds) {
  const validSet = new Set(workspace.members.map((m) => String(m.user?._id || m.user)));
  return candidateIds.filter((id) => validSet.has(String(id)));
}

router.get(
  '/workspaces/:workspaceId/projects',
  requireWorkspaceRole(['owner', 'admin', 'member', 'viewer']),
  asyncHandler(async (req, res) => {
    const filter = { workspace: req.workspace._id };
    if (typeof req.query.status === 'string' && req.query.status && req.query.status !== 'all') {
      filter.status = req.query.status;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ name: regex }, { key: regex }, { description: regex }];
    }

    const projects = await Project.find(filter)
      .populate('owner', 'name email avatarColor')
      .populate('members', 'name email avatarColor jobTitle')
      .sort({ createdAt: -1 });

    const enriched = await attachTaskProgress(projects);
    res.json({ projects: enriched });
  })
);

router.post(
  '/workspaces/:workspaceId/projects',
  requireWorkspaceRole(['owner', 'admin', 'member']),
  [
    body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Project name must be 2–100 characters'),
    body('key')
      .trim()
      .isLength({ min: 2, max: 8 })
      .isAlphanumeric()
      .withMessage('Project key must be 2–8 alphanumeric characters'),
    body('description').optional().trim().isLength({ max: 1000 }),
    body('status').optional().isIn(['planning', 'active', 'on_hold', 'completed']),
    body('color').optional().matches(/^#[0-9a-fA-F]{6}$/).withMessage('Invalid color hex'),
    body('deadline').optional({ nullable: true }).isISO8601(),
    body('members').optional().isArray(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { name, key, description, status, color, deadline, members } = req.body;
    const upperKey = key.toUpperCase();

    const exists = await Project.findOne({ workspace: req.workspace._id, key: upperKey });
    if (exists) {
      return res.status(409).json({ message: `Project key "${upperKey}" already exists in this workspace` });
    }

    const rawMembers = Array.isArray(members) && members.length > 0 ? members : [req.user._id];
    const memberIds = filterWorkspaceMembers(req.workspace, rawMembers);
    if (!memberIds.some((id) => String(id) === String(req.user._id))) {
      memberIds.push(req.user._id);
    }

    const project = await Project.create({
      workspace: req.workspace._id,
      name,
      key: upperKey,
      description: description || '',
      status: status || 'active',
      color: color || '#4F46E5',
      deadline: deadline || null,
      owner: req.user._id,
      members: memberIds,
    });

    const populated = await Project.findById(project._id)
      .populate('owner', 'name email avatarColor')
      .populate('members', 'name email avatarColor jobTitle');

    await recordActivity({
      workspace: req.workspace._id,
      project: project._id,
      actor: req.user._id,
      action: 'created project',
      targetType: 'project',
      targetTitle: project.name,
      details: `Key: ${project.key}`,
    });

    const [enriched] = await attachTaskProgress([populated]);
    emitWorkspaceEvent(req.workspace._id, 'project:created', enriched);
    res.status(201).json({ project: enriched });
  })
);

router.get(
  '/projects/:projectId',
  [param('projectId').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.projectId)
      .populate('owner', 'name email avatarColor')
      .populate('members', 'name email avatarColor jobTitle');
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const { member } = await getWorkspaceMembership(project.workspace, req.user._id);
    if (!member) {
      return res.status(403).json({ message: 'You do not have access to this project' });
    }

    const [enriched] = await attachTaskProgress([project]);
    res.json({ project: enriched, myRole: member.role });
  })
);

router.patch(
  '/projects/:projectId',
  [
    param('projectId').isMongoId(),
    body('name').optional().trim().isLength({ min: 2, max: 100 }),
    body('description').optional().trim().isLength({ max: 1000 }),
    body('status').optional().isIn(['planning', 'active', 'on_hold', 'completed']),
    body('color').optional().matches(/^#[0-9a-fA-F]{6}$/).withMessage('Invalid color hex'),
    body('deadline').optional({ nullable: true }).isISO8601(),
    body('members').optional().isArray(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.projectId);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const { workspace, member } = await getWorkspaceMembership(project.workspace, req.user._id);
    if (!member || member.role === 'viewer') {
      return res.status(403).json({ message: 'Insufficient permissions to edit project' });
    }

    const allowed = ['name', 'description', 'status', 'color', 'deadline'];
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        project[field] = req.body[field];
      }
    }
    if (Array.isArray(req.body.members)) {
      project.members = filterWorkspaceMembers(workspace, req.body.members);
    }
    await project.save();

    const populated = await Project.findById(project._id)
      .populate('owner', 'name email avatarColor')
      .populate('members', 'name email avatarColor jobTitle');

    await recordActivity({
      workspace: project.workspace,
      project: project._id,
      actor: req.user._id,
      action: 'updated project',
      targetType: 'project',
      targetTitle: project.name,
      details: `Status: ${project.status}`,
    });

    const [enriched] = await attachTaskProgress([populated]);
    emitWorkspaceEvent(project.workspace, 'project:updated', enriched);
    res.json({ project: enriched });
  })
);

router.delete(
  '/projects/:projectId',
  [param('projectId').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.projectId);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const { member } = await getWorkspaceMembership(project.workspace, req.user._id);
    const isProjectOwner = String(project.owner) === String(req.user._id);
    if (!member || (!['owner', 'admin'].includes(member.role) && !isProjectOwner)) {
      return res.status(403).json({ message: 'Only workspace admins or project owner can delete a project' });
    }

    const tasks = await Task.find({ project: project._id }).select('_id attachments').lean();
    const taskIds = tasks.map((t) => t._id);
    const attachments = tasks.flatMap((t) => t.attachments || []);

    await Promise.all([
      Comment.deleteMany({ task: { $in: taskIds } }),
      Task.deleteMany({ project: project._id }),
      Project.deleteOne({ _id: project._id }),
    ]);

    deleteAttachmentFiles(attachments);

    await recordActivity({
      workspace: project.workspace,
      actor: req.user._id,
      action: 'deleted project',
      targetType: 'project',
      targetTitle: project.name,
    });

    emitWorkspaceEvent(project.workspace, 'project:deleted', { projectId: project._id });
    res.json({ message: 'Project deleted successfully' });
  })
);

export default router;
