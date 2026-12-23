import { Router } from 'express';
import { body, param } from 'express-validator';
import fs from 'node:fs';
import path from 'node:path';
import { Task } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { Comment } from '../models/Comment.js';
import { asyncHandler, validate } from '../middleware/errorHandler.js';
import { getWorkspaceMembership, requireAuth, requireWorkspaceRole } from '../middleware/auth.js';
import { deleteAttachmentFiles, uploadAttachment, uploadDir } from '../middleware/upload.js';
import { escapeRegex } from '../middleware/sanitize.js';
import { createNotification, emitWorkspaceEvent, recordActivity } from '../utils/realtime.js';

const router = Router();
router.use(requireAuth);

const TASK_POPULATE = [
  { path: 'assignee', select: 'name email jobTitle avatarColor avatarUrl' },
  { path: 'createdBy', select: 'name email avatarColor avatarUrl' },
  { path: 'project', select: 'name key color' },
];

const STATUS_LABEL = {
  todo: 'To Do',
  in_progress: 'In Progress',
  review: 'Review',
  completed: 'Completed',
};

function isWorkspaceMember(workspace, userId) {
  return workspace.members.some((m) => String(m.user?._id || m.user) === String(userId));
}

// Pre-auth middleware before Multer writes any file to disk
const verifyTaskUploadAccess = asyncHandler(async (req, res, next) => {
  const task = await Task.findById(req.params.taskId);
  if (!task) {
    return res.status(404).json({ message: 'Task not found' });
  }
  const { member } = await getWorkspaceMembership(task.workspace, req.user._id);
  if (!member || member.role === 'viewer') {
    return res.status(403).json({ message: 'Viewers cannot upload attachments' });
  }
  req.targetTask = task;
  next();
});

router.get(
  '/workspaces/:workspaceId/tasks',
  requireWorkspaceRole(['owner', 'admin', 'member', 'viewer']),
  asyncHandler(async (req, res) => {
    const filter = { workspace: req.workspace._id };
    if (typeof req.query.projectId === 'string' && req.query.projectId && req.query.projectId !== 'all') {
      filter.project = req.query.projectId;
    }
    if (typeof req.query.status === 'string' && req.query.status && req.query.status !== 'all') {
      filter.status = req.query.status;
    }
    if (typeof req.query.priority === 'string' && req.query.priority && req.query.priority !== 'all') {
      filter.priority = req.query.priority;
    }
    if (typeof req.query.assignee === 'string' && req.query.assignee && req.query.assignee !== 'all') {
      filter.assignee = req.query.assignee === 'unassigned' ? null : req.query.assignee;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ title: regex }, { description: regex }, { taskKey: regex }, { tags: regex }];
    }

    const tasks = await Task.find(filter)
      .populate(TASK_POPULATE)
      .sort({ order: 1, createdAt: -1 });

    res.json({ tasks });
  })
);

router.post(
  '/workspaces/:workspaceId/tasks',
  requireWorkspaceRole(['owner', 'admin', 'member']),
  [
    body('projectId').isMongoId().withMessage('Valid project ID is required'),
    body('title').trim().isLength({ min: 2, max: 160 }).withMessage('Task title must be 2–160 characters'),
    body('description').optional().trim().isLength({ max: 4000 }),
    body('status').optional().isIn(['todo', 'in_progress', 'review', 'completed']),
    body('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
    body('assignee').optional({ nullable: true }).isMongoId().withMessage('Invalid assignee ID'),
    body('deadline').optional({ nullable: true }).isISO8601().withMessage('Invalid deadline'),
    body('tags').optional().isArray(),
    body('subtasks').optional().isArray(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { projectId, title, description, status, priority, assignee, tags, deadline, subtasks } =
      req.body;

    if (assignee && !isWorkspaceMember(req.workspace, assignee)) {
      return res.status(400).json({ message: 'Assignee must be a member of this workspace' });
    }

    const project = await Project.findOneAndUpdate(
      { _id: projectId, workspace: req.workspace._id },
      { $inc: { taskCounter: 1 } },
      { new: true }
    );
    if (!project) {
      return res.status(404).json({ message: 'Project not found in this workspace' });
    }

    const taskStatus = status || 'todo';
    const maxOrderDoc = await Task.findOne({ workspace: req.workspace._id, status: taskStatus })
      .sort({ order: -1 })
      .select('order')
      .lean();

    const cleanTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim().slice(0, 30)).filter(Boolean).slice(0, 15)
      : [];
    const cleanSubtasks = Array.isArray(subtasks)
      ? subtasks
          .filter((s) => s && typeof s.title === 'string' && s.title.trim())
          .map((s) => ({ title: s.title.trim().slice(0, 140), completed: Boolean(s.completed) }))
      : [];

    const task = await Task.create({
      workspace: req.workspace._id,
      project: project._id,
      taskKey: `${project.key}-${project.taskCounter}`,
      title,
      description: description || '',
      status: taskStatus,
      priority: priority || 'medium',
      order: maxOrderDoc ? maxOrderDoc.order + 1 : 0,
      assignee: assignee || null,
      createdBy: req.user._id,
      tags: cleanTags,
      deadline: deadline || null,
      subtasks: cleanSubtasks,
      completedAt: taskStatus === 'completed' ? new Date() : null,
    });

    const populated = await Task.findById(task._id).populate(TASK_POPULATE);

    await recordActivity({
      workspace: req.workspace._id,
      project: project._id,
      task: task._id,
      actor: req.user._id,
      action: 'created task',
      targetType: 'task',
      targetTitle: `${task.taskKey}: ${task.title}`,
      details: `Priority: ${task.priority}`,
    });

    if (assignee) {
      await createNotification({
        recipient: assignee,
        workspace: req.workspace._id,
        actor: req.user._id,
        type: 'task_assigned',
        title: `Assigned to ${task.taskKey}`,
        message: `${req.user.name} assigned you to "${task.title}".`,
        link: `/tasks/${task._id}`,
      });
    }

    emitWorkspaceEvent(req.workspace._id, 'task:created', populated);
    res.status(201).json({ task: populated });
  })
);

router.get(
  '/tasks/:taskId',
  [param('taskId').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.taskId).populate(TASK_POPULATE);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { workspace, member } = await getWorkspaceMembership(task.workspace, req.user._id);
    if (!member) {
      return res.status(403).json({ message: 'You do not have access to this task' });
    }

    const comments = await Comment.find({ task: task._id })
      .populate('author', 'name email jobTitle avatarColor avatarUrl')
      .sort({ createdAt: 1 });

    res.json({ task, comments, myRole: member.role, workspaceMembers: workspace.members });
  })
);

router.patch(
  '/tasks/:taskId',
  [
    param('taskId').isMongoId(),
    body('title').optional().trim().isLength({ min: 2, max: 160 }),
    body('description').optional().trim().isLength({ max: 4000 }),
    body('status').optional().isIn(['todo', 'in_progress', 'review', 'completed']),
    body('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
    body('assignee').optional({ nullable: true }).isMongoId(),
    body('deadline').optional({ nullable: true }).isISO8601(),
    body('tags').optional().isArray(),
    body('subtasks').optional().isArray(),
    body('order').optional().isNumeric(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { workspace, member } = await getWorkspaceMembership(task.workspace, req.user._id);
    if (!member || member.role === 'viewer') {
      return res.status(403).json({ message: 'Viewers cannot modify tasks' });
    }

    if (req.body.assignee && !isWorkspaceMember(workspace, req.body.assignee)) {
      return res.status(400).json({ message: 'Assignee must be a member of this workspace' });
    }

    const prevStatus = task.status;
    const prevAssignee = task.assignee ? String(task.assignee) : null;

    const editable = ['title', 'description', 'status', 'priority', 'assignee', 'deadline', 'order'];
    for (const field of editable) {
      if (req.body[field] !== undefined) {
        task[field] = req.body[field];
      }
    }
    if (Array.isArray(req.body.tags)) {
      task.tags = req.body.tags.map((t) => String(t).trim().slice(0, 30)).filter(Boolean).slice(0, 15);
    }
    if (Array.isArray(req.body.subtasks)) {
      task.subtasks = req.body.subtasks
        .filter((s) => s && typeof s.title === 'string' && s.title.trim())
        .map((s) => ({
          ...(s._id ? { _id: s._id } : {}),
          title: s.title.trim().slice(0, 140),
          completed: Boolean(s.completed),
        }));
    }

    if (task.status === 'completed' && prevStatus !== 'completed') {
      task.completedAt = new Date();
    } else if (task.status !== 'completed') {
      task.completedAt = null;
    }

    await task.save();
    const populated = await Task.findById(task._id).populate(TASK_POPULATE);

    const details =
      prevStatus !== task.status
        ? `Moved from ${STATUS_LABEL[prevStatus]} to ${STATUS_LABEL[task.status]}`
        : 'Updated task details';

    await recordActivity({
      workspace: task.workspace,
      project: task.project,
      task: task._id,
      actor: req.user._id,
      action: prevStatus !== task.status ? 'moved task' : 'updated task',
      targetType: 'task',
      targetTitle: `${task.taskKey}: ${task.title}`,
      details,
    });

    if (task.assignee && String(task.assignee) !== prevAssignee) {
      await createNotification({
        recipient: task.assignee,
        workspace: task.workspace,
        actor: req.user._id,
        type: 'task_assigned',
        title: `Assigned to ${task.taskKey}`,
        message: `${req.user.name} assigned you to "${task.title}".`,
        link: `/tasks/${task._id}`,
      });
    } else if (prevStatus !== task.status && task.assignee) {
      await createNotification({
        recipient: task.assignee,
        workspace: task.workspace,
        actor: req.user._id,
        type: 'task_status',
        title: `${task.taskKey} status changed`,
        message: `${req.user.name} moved "${task.title}" to ${STATUS_LABEL[task.status]}.`,
        link: `/tasks/${task._id}`,
      });
    }

    emitWorkspaceEvent(task.workspace, 'task:updated', populated);
    res.json({ task: populated });
  })
);

router.patch(
  '/tasks/:taskId/move',
  [
    param('taskId').isMongoId(),
    body('status').isIn(['todo', 'in_progress', 'review', 'completed']).withMessage('Valid status required'),
    body('order').optional().isNumeric(),
    body('orderedIds').optional().isArray(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { member } = await getWorkspaceMembership(task.workspace, req.user._id);
    if (!member || member.role === 'viewer') {
      return res.status(403).json({ message: 'Viewers cannot move tasks' });
    }

    const prevStatus = task.status;
    task.status = req.body.status;
    if (req.body.order !== undefined) {
      task.order = Number(req.body.order);
    }
    task.completedAt = task.status === 'completed' ? new Date() : null;
    await task.save();

    // Persist exact column order when @dnd-kit sends the re-ordered list of IDs
    if (Array.isArray(req.body.orderedIds) && req.body.orderedIds.length > 0) {
      const ops = req.body.orderedIds.map((id, idx) => ({
        updateOne: {
          filter: { _id: id, workspace: task.workspace },
          update: { $set: { order: idx, status: req.body.status } },
        },
      }));
      await Task.bulkWrite(ops);
    }

    const populated = await Task.findById(task._id).populate(TASK_POPULATE);

    if (prevStatus !== task.status) {
      await recordActivity({
        workspace: task.workspace,
        project: task.project,
        task: task._id,
        actor: req.user._id,
        action: 'moved task',
        targetType: 'task',
        targetTitle: `${task.taskKey}: ${task.title}`,
        details: `Moved from ${STATUS_LABEL[prevStatus]} to ${STATUS_LABEL[task.status]}`,
      });

      if (task.assignee) {
        await createNotification({
          recipient: task.assignee,
          workspace: task.workspace,
          actor: req.user._id,
          type: 'task_status',
          title: `${task.taskKey} moved to ${STATUS_LABEL[task.status]}`,
          message: `${req.user.name} moved "${task.title}" to ${STATUS_LABEL[task.status]}.`,
          link: `/tasks/${task._id}`,
        });
      }
    }

    emitWorkspaceEvent(task.workspace, 'task:moved', populated);
    res.json({ task: populated });
  })
);

router.delete(
  '/tasks/:taskId',
  [param('taskId').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { member } = await getWorkspaceMembership(task.workspace, req.user._id);
    if (!member || member.role === 'viewer') {
      return res.status(403).json({ message: 'Viewers cannot delete tasks' });
    }

    const attachments = [...(task.attachments || [])];
    await Promise.all([
      Comment.deleteMany({ task: task._id }),
      Task.deleteOne({ _id: task._id }),
    ]);

    deleteAttachmentFiles(attachments);

    await recordActivity({
      workspace: task.workspace,
      project: task.project,
      actor: req.user._id,
      action: 'deleted task',
      targetType: 'task',
      targetTitle: `${task.taskKey}: ${task.title}`,
    });

    emitWorkspaceEvent(task.workspace, 'task:deleted', { taskId: task._id });
    res.json({ message: 'Task deleted successfully' });
  })
);

router.post(
  '/tasks/:taskId/attachments',
  [param('taskId').isMongoId()],
  validate,
  verifyTaskUploadAccess,
  uploadAttachment.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const task = req.targetTask;
    const attachment = task.attachments.create({
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      url: '',
      uploadedBy: req.user._id,
    });
    attachment.url = `/api/tasks/${task._id}/attachments/${attachment._id}/download`;
    task.attachments.push(attachment);
    await task.save();

    const populated = await Task.findById(task._id).populate(TASK_POPULATE);

    await recordActivity({
      workspace: task.workspace,
      project: task.project,
      task: task._id,
      actor: req.user._id,
      action: 'attached file',
      targetType: 'attachment',
      targetTitle: req.file.originalname,
      details: `Task ${task.taskKey}`,
    });

    emitWorkspaceEvent(task.workspace, 'task:updated', populated);
    res.status(201).json({ task: populated });
  })
);

router.get(
  '/tasks/:taskId/attachments/:attachmentId/download',
  [param('taskId').isMongoId(), param('attachmentId').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.taskId);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    const { member } = await getWorkspaceMembership(task.workspace, req.user._id);
    if (!member) return res.status(403).json({ message: 'Access denied' });

    const target = task.attachments.id(req.params.attachmentId);
    if (!target) return res.status(404).json({ message: 'Attachment not found' });

    const filePath = path.join(uploadDir, path.basename(target.filename));
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'Attachment file missing on server' });
    }

    res.setHeader('Content-Type', target.mimetype || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(target.originalName).replace(/"/g, '')}"`);
    res.sendFile(filePath);
  })
);

router.delete(
  '/tasks/:taskId/attachments/:attachmentId',
  [param('taskId').isMongoId(), param('attachmentId').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { member } = await getWorkspaceMembership(task.workspace, req.user._id);
    if (!member || member.role === 'viewer') {
      return res.status(403).json({ message: 'Insufficient permissions' });
    }

    const target = task.attachments.id(req.params.attachmentId);
    if (!target) {
      return res.status(404).json({ message: 'Attachment not found' });
    }

    deleteAttachmentFiles([target]);
    target.deleteOne();
    await task.save();

    const populated = await Task.findById(task._id).populate(TASK_POPULATE);
    emitWorkspaceEvent(task.workspace, 'task:updated', populated);
    res.json({ task: populated });
  })
);

router.get(
  '/tasks/:taskId/comments',
  [param('taskId').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { member } = await getWorkspaceMembership(task.workspace, req.user._id);
    if (!member) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const comments = await Comment.find({ task: task._id })
      .populate('author', 'name email jobTitle avatarColor avatarUrl')
      .sort({ createdAt: 1 });
    res.json({ comments });
  })
);

router.post(
  '/tasks/:taskId/comments',
  [
    param('taskId').isMongoId(),
    body('content').trim().isLength({ min: 1, max: 2000 }).withMessage('Comment cannot be empty'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { member } = await getWorkspaceMembership(task.workspace, req.user._id);
    if (!member || member.role === 'viewer') {
      return res.status(403).json({ message: 'Viewers cannot post comments' });
    }

    const comment = await Comment.create({
      task: task._id,
      workspace: task.workspace,
      author: req.user._id,
      content: req.body.content,
    });

    const populated = await Comment.findById(comment._id).populate(
      'author',
      'name email jobTitle avatarColor avatarUrl'
    );

    await recordActivity({
      workspace: task.workspace,
      project: task.project,
      task: task._id,
      actor: req.user._id,
      action: 'commented on',
      targetType: 'comment',
      targetTitle: `${task.taskKey}: ${task.title}`,
      details: req.body.content.slice(0, 80),
    });

    const recipients = new Set();
    if (task.assignee) recipients.add(String(task.assignee));
    if (task.createdBy) recipients.add(String(task.createdBy));
    for (const recipient of recipients) {
      await createNotification({
        recipient,
        workspace: task.workspace,
        actor: req.user._id,
        type: 'comment',
        title: `New comment on ${task.taskKey}`,
        message: `${req.user.name}: "${req.body.content.slice(0, 90)}"`,
        link: `/tasks/${task._id}`,
      });
    }

    emitWorkspaceEvent(task.workspace, 'comment:created', { taskId: task._id, comment: populated });
    res.status(201).json({ comment: populated });
  })
);

router.delete(
  '/comments/:commentId',
  [param('commentId').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const comment = await Comment.findById(req.params.commentId);
    if (!comment) {
      return res.status(404).json({ message: 'Comment not found' });
    }

    const { member } = await getWorkspaceMembership(comment.workspace, req.user._id);
    const isAuthor = String(comment.author) === String(req.user._id);
    if (!member || (!isAuthor && !['owner', 'admin'].includes(member.role))) {
      return res.status(403).json({ message: 'Not authorized to delete this comment' });
    }

    await Comment.deleteOne({ _id: comment._id });
    emitWorkspaceEvent(comment.workspace, 'comment:deleted', {
      taskId: comment.task,
      commentId: comment._id,
    });
    res.json({ message: 'Comment deleted' });
  })
);

export default router;
