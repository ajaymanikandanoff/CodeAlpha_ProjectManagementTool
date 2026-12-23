import { Router } from 'express';
import { param } from 'express-validator';
import { Notification } from '../models/Notification.js';
import { Task } from '../models/Task.js';
import { asyncHandler, validate } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { createNotification } from '../utils/realtime.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter = { recipient: req.user._id };
    if (req.query.unreadOnly === 'true') {
      filter.read = false;
    }

    const notifications = await Notification.find(filter)
      .populate('actor', 'name email avatarColor avatarUrl')
      .sort({ createdAt: -1 })
      .limit(50);

    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      read: false,
    });

    res.json({ notifications, unreadCount });
  })
);

router.patch(
  '/read-all',
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ recipient: req.user._id, read: false }, { read: true });
    res.json({ message: 'All notifications marked as read' });
  })
);

router.patch(
  '/:id/read',
  [param('id').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id },
      { read: true },
      { new: true }
    );
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    res.json({ notification });
  })
);

router.delete(
  '/:id',
  [param('id').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const deleted = await Notification.findOneAndDelete({
      _id: req.params.id,
      recipient: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    res.json({ message: 'Notification removed' });
  })
);

router.delete(
  '/',
  asyncHandler(async (req, res) => {
    await Notification.deleteMany({ recipient: req.user._id });
    res.json({ message: 'Notifications cleared' });
  })
);

router.post(
  '/check-deadlines',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const todayKey = now.toISOString().slice(0, 10);

    const tasks = await Task.find({
      assignee: req.user._id,
      status: { $ne: 'completed' },
      deadline: { $ne: null, $lte: next24h },
    }).lean();

    const created = [];
    for (const task of tasks) {
      const isOverdue = new Date(task.deadline) < now;
      const notif = await createNotification({
        recipient: req.user._id,
        workspace: task.workspace,
        type: 'deadline_reminder',
        title: isOverdue ? `Overdue: ${task.taskKey}` : `Due soon: ${task.taskKey}`,
        message: isOverdue
          ? `"${task.title}" is past its due date.`
          : `"${task.title}" is due within 24 hours.`,
        link: `/tasks/${task._id}`,
        dedupeKey: `deadline-${task._id}-${todayKey}`,
      });
      if (notif) created.push(notif);
    }

    res.json({ checked: tasks.length, reminders: created.length });
  })
);

export default router;
