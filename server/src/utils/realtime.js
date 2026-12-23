import { Activity } from '../models/Activity.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';

let ioInstance = null;

export function setIO(io) {
  ioInstance = io;
}

export function getIO() {
  return ioInstance;
}

export function emitWorkspaceEvent(workspaceId, event, payload) {
  if (!ioInstance || !workspaceId) return;
  ioInstance.to(`workspace:${String(workspaceId)}`).emit(event, payload);
}

const PREF_BY_TYPE = {
  task_assigned: 'taskAssigned',
  comment: 'comments',
  deadline_reminder: 'deadlines',
  task_status: 'statusChanges',
};

export async function createNotification({
  recipient,
  workspace = null,
  actor = null,
  type,
  title,
  message,
  link = '/dashboard',
  dedupeKey = null,
}) {
  if (!recipient) return null;
  if (actor && String(recipient) === String(actor)) return null;

  const prefKey = PREF_BY_TYPE[type];
  if (prefKey) {
    const recipientUser = await User.findById(recipient).select('notificationPrefs').lean();
    if (recipientUser?.notificationPrefs?.[prefKey] === false) {
      return null;
    }
  }

  if (dedupeKey) {
    const exists = await Notification.findOne({ recipient, dedupeKey });
    if (exists) return exists;
  }

  const notif = await Notification.create({
    recipient,
    workspace,
    actor,
    type,
    title,
    message,
    link,
    dedupeKey,
  });

  const populated = await Notification.findById(notif._id).populate(
    'actor',
    'name email avatarColor avatarUrl'
  );

  if (ioInstance) {
    const unreadCount = await Notification.countDocuments({ recipient, read: false });
    ioInstance.to(`user:${String(recipient)}`).emit('notification:new', populated);
    ioInstance.to(`user:${String(recipient)}`).emit('notification:count', unreadCount);
  }
  return populated;
}

export async function recordActivity({
  workspace,
  project = null,
  task = null,
  actor,
  action,
  targetType,
  targetTitle,
  details = '',
}) {
  const activity = await Activity.create({
    workspace,
    project,
    task,
    actor,
    action,
    targetType,
    targetTitle,
    details,
  });

  const populated = await Activity.findById(activity._id)
    .populate('actor', 'name email avatarColor avatarUrl')
    .populate('project', 'name key color');

  emitWorkspaceEvent(workspace, 'activity:new', populated);
  return populated;
}
