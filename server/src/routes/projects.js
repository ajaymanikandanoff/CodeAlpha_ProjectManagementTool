import { Router } from 'express';
import { body } from 'express-validator';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { asyncHandler, validate } from '../middleware/errorHandler.js';
import { getWorkspaceMembership, requireAuth, requireWorkspaceRole } from '../middleware/auth.js';
import { emitWorkspaceEvent, recordActivity } from '../utils/realtime.js';

const router = Router();
router.use(requireAuth);

async function attachTaskProgress(projects) {
  const projectIds = projects.map((p) => p._id);
  const tasks = await Task.find({ project: { $in: projectIds } }).select('project status').lean();

  return projects.map((p) => {
    const pTasks = tasks.filter((t) => String(t.project) === String(p._id));
    const completedTasks = pTasks.filter((t) => t.status === 'completed').length;
    const totalTasks = pTasks.length;
    return {
      ...(p.toObject ? p.toObject() : p),
      totalTasks,
      completedTasks,
      progress: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
    };
  });
}

router.get(
  '/workspaces/:workspaceId/projects',
  requireWorkspaceRole(['owner', 'admin', 'member', 'viewer']),
  asyncHandler(async (req, res) => {
    const filter = { workspace: req.workspace._id };
    if (req.query.status && req.query.status !== 'all') {
      filter.status = req.query.status;
    }
    if (req.query.search) {
      const regex = new RegExp(req.query.search.trim(), 'i');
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
    body('color').optional().isString(),
    body('deadline').optional({ nullable: true }).isISO8601(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { name, key, description, status, color, deadline, members } = req.body;
    const upperKey = key.toUpperCase();

    const exists = await Project.findOne({ workspace: req.workspace._id, key: upperKey });
    if (exists) {
      return res.status(409).json({ message: `Project key "${upperKey}" already exists in this workspace` });
    }

    const memberIds = Array.isArray(members) && members.length > 0 ? members : [req.user._id];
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
    body('name').optional().trim().isLength({ min: 2, max: 100 }),
    body('description').optional().trim().isLength({ max: 1000 }),
    body('status').optional().isIn(['planning', 'active', 'on_hold', 'completed']),
    body('color').optional().isString(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.projectId);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const { member } = await getWorkspaceMembership(project.workspace, req.user._id);
    if (!member || member.role === 'viewer') {
      return res.status(403).json({ message: 'Insufficient permissions to edit project' });
    }

    const allowed = ['name', 'description', 'status', 'color', 'deadline', 'members'];
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        project[field] = req.body[field];
      }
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

    const taskIds = await Task.find({ project: project._id }).distinct('_id');
    await Promise.all([
      Comment.deleteMany({ task: { $in: taskIds } }),
      Task.deleteMany({ project: project._id }),
      Project.deleteOne({ _id: project._id }),
    ]);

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
