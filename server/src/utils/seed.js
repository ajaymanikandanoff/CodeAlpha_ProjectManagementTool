import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { Activity } from '../models/Activity.js';
import { Notification } from '../models/Notification.js';

async function ensureTeammate({ name, email, jobTitle, bio, avatarColor }) {
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name,
      email,
      password: 'Password123!',
      jobTitle,
      bio,
      avatarColor,
    });
  }
  return user;
}

/**
 * Provisions a ready-to-use "Strata Product Studio" sample workspace
 * (3 projects, 13 tasks, subtasks, comments, activity log, notifications)
 * for any user who does not yet belong to a workspace.
 */
export async function provisionSampleWorkspaceForUser(ownerUser) {
  if (!ownerUser?._id) return null;

  const existingWs = await Workspace.findOne({ 'members.user': ownerUser._id });
  if (existingWs) return existingWs;

  const [maya, liam, elena] = await Promise.all([
    ensureTeammate({
      name: 'Maya Chen',
      email: 'maya@strata.dev',
      jobTitle: 'Staff Frontend Architect',
      bio: 'Design systems, motion choreography, and accessible React architecture.',
      avatarColor: '#0EA5E9',
    }),
    ensureTeammate({
      name: 'Liam Patel',
      email: 'liam@strata.dev',
      jobTitle: 'Principal Backend Engineer',
      bio: 'Distributed systems, real-time sockets, and API reliability.',
      avatarColor: '#10B981',
    }),
    ensureTeammate({
      name: 'Elena Rostova',
      email: 'elena@strata.dev',
      jobTitle: 'Lead Product Designer',
      bio: 'Craft-obsessed designer turning complex workflows into calm UI.',
      avatarColor: '#EC4899',
    }),
  ]);

  const workspace = await Workspace.create({
    name: 'Strata Product Studio',
    slug: `strata-product-studio-${String(ownerUser._id).slice(-6)}-${Date.now().toString(36)}`,
    description: 'Core product engineering, design systems, and launch operations.',
    color: '#4F46E5',
    owner: ownerUser._id,
    members: [
      { user: ownerUser._id, role: 'owner' },
      { user: maya._id, role: 'admin' },
      { user: liam._id, role: 'member' },
      { user: elena._id, role: 'member' },
    ],
  });

  const now = new Date();
  const day = (offset) => new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);

  const [webProj, mobileProj, dsProj] = await Promise.all([
    Project.create({
      workspace: workspace._id,
      name: 'Strata Cloud v2.0',
      key: 'STR',
      description: 'Next-generation workspace collaboration platform with real-time Kanban, analytics, and automated workflows.',
      status: 'active',
      color: '#4F46E5',
      deadline: day(18),
      owner: ownerUser._id,
      members: [ownerUser._id, maya._id, liam._id, elena._id],
      taskCounter: 6,
    }),
    Project.create({
      workspace: workspace._id,
      name: 'Mobile Companion App',
      key: 'MOB',
      description: 'iOS and Android triage client with push notifications and offline-first sync.',
      status: 'active',
      color: '#0EA5E9',
      deadline: day(28),
      owner: maya._id,
      members: [ownerUser._id, maya._id, liam._id],
      taskCounter: 4,
    }),
    Project.create({
      workspace: workspace._id,
      name: 'Prism Design System',
      key: 'PDS',
      description: 'Unified accessible UI tokens, dark mode surfaces, and motion primitives.',
      status: 'planning',
      color: '#10B981',
      deadline: day(40),
      owner: elena._id,
      members: [ownerUser._id, maya._id, elena._id],
      taskCounter: 3,
    }),
  ]);

  const tasks = await Task.create([
    {
      workspace: workspace._id,
      project: webProj._id,
      taskKey: 'STR-1',
      title: 'Implement JWT session refresh & role-based workspace guards',
      description: 'Add middleware checks for owner, admin, member, and viewer permissions across workspace and project routes.',
      status: 'completed',
      priority: 'urgent',
      order: 0,
      assignee: liam._id,
      createdBy: ownerUser._id,
      tags: ['security', 'backend'],
      deadline: day(-2),
      completedAt: day(-1),
      subtasks: [
        { title: 'Create requireWorkspaceRole middleware', completed: true },
        { title: 'Add unit tests for viewer restrictions', completed: true },
      ],
    },
    {
      workspace: workspace._id,
      project: webProj._id,
      taskKey: 'STR-2',
      title: 'Build real-time Kanban drag-and-drop synchronization',
      description: 'Sync column transitions and card ordering across active workspace clients over Socket.IO with optimistic rollback.',
      status: 'in_progress',
      priority: 'high',
      order: 0,
      assignee: maya._id,
      createdBy: ownerUser._id,
      tags: ['frontend', 'realtime'],
      deadline: day(1),
      subtasks: [
        { title: 'Wire drag handlers & drop zones', completed: true },
        { title: 'Emit task:moved socket events', completed: true },
        { title: 'Add keyboard fallback controls', completed: false },
      ],
    },
    {
      workspace: workspace._id,
      project: webProj._id,
      taskKey: 'STR-3',
      title: 'Design executive analytics dashboard with velocity charts',
      description: 'Create Recharts area & distribution graphs showing weekly throughput, overdue tasks, and team workload.',
      status: 'review',
      priority: 'high',
      order: 0,
      assignee: elena._id,
      createdBy: maya._id,
      tags: ['analytics', 'ui'],
      deadline: day(2),
      subtasks: [
        { title: 'KPI summary cards with trend badges', completed: true },
        { title: 'Responsive chart container theming', completed: true },
      ],
    },
    {
      workspace: workspace._id,
      project: webProj._id,
      taskKey: 'STR-4',
      title: 'Add file attachment scanning and S3-compatible storage adapter',
      description: 'Validate mime types, enforce 10MB cap, and expose secure attachment downloads inside task details.',
      status: 'todo',
      priority: 'medium',
      order: 0,
      assignee: liam._id,
      createdBy: ownerUser._id,
      tags: ['storage', 'api'],
      deadline: day(5),
      subtasks: [
        { title: 'Configure Multer allowlist', completed: true },
        { title: 'Render attachment preview cards', completed: false },
      ],
    },
    {
      workspace: workspace._id,
      project: webProj._id,
      taskKey: 'STR-5',
      title: 'Optimize calendar view keyboard navigation and deadline badges',
      description: 'Ensure overdue tasks surface clearly on the monthly schedule and trigger deadline reminder notifications.',
      status: 'todo',
      priority: 'low',
      order: 1,
      assignee: maya._id,
      createdBy: elena._id,
      tags: ['calendar', 'a11y'],
      deadline: day(9),
    },
    {
      workspace: workspace._id,
      project: webProj._id,
      taskKey: 'STR-6',
      title: 'Production load testing for Socket.IO room fan-out',
      description: 'Benchmark 500 concurrent workspace sockets emitting live task and comment updates.',
      status: 'completed',
      priority: 'medium',
      order: 1,
      assignee: liam._id,
      createdBy: ownerUser._id,
      tags: ['performance'],
      deadline: day(-4),
      completedAt: day(-3),
    },
    {
      workspace: workspace._id,
      project: mobileProj._id,
      taskKey: 'MOB-1',
      title: 'Push notification deep-linking for assigned tasks',
      description: 'Route mobile push payloads straight into the task detail view and mark notifications read.',
      status: 'in_progress',
      priority: 'urgent',
      order: 1,
      assignee: liam._id,
      createdBy: maya._id,
      tags: ['mobile', 'notifications'],
      deadline: day(0),
    },
    {
      workspace: workspace._id,
      project: mobileProj._id,
      taskKey: 'MOB-2',
      title: 'Offline mutation queue for task comments and status updates',
      description: 'Persist pending actions locally and replay sequentially when network connectivity returns.',
      status: 'todo',
      priority: 'high',
      order: 2,
      assignee: ownerUser._id,
      createdBy: maya._id,
      tags: ['sync', 'mobile'],
      deadline: day(7),
    },
    {
      workspace: workspace._id,
      project: mobileProj._id,
      taskKey: 'MOB-3',
      title: 'Biometric passkey unlock screen prototype',
      description: 'Integrate WebAuthn / FaceID prompt for enterprise workspaces.',
      status: 'review',
      priority: 'medium',
      order: 1,
      assignee: elena._id,
      createdBy: ownerUser._id,
      tags: ['security', 'design'],
      deadline: day(4),
    },
    {
      workspace: workspace._id,
      project: mobileProj._id,
      taskKey: 'MOB-4',
      title: 'Configure CI/CD TestFlight release pipeline',
      description: 'Automate nightly builds on merge to main.',
      status: 'completed',
      priority: 'low',
      order: 2,
      assignee: maya._id,
      createdBy: ownerUser._id,
      tags: ['devops'],
      deadline: day(-1),
      completedAt: day(-1),
    },
    {
      workspace: workspace._id,
      project: dsProj._id,
      taskKey: 'PDS-1',
      title: 'Audit WCAG AA contrast ratios across dark mode surfaces',
      description: 'Verify slate, indigo, emerald, amber, and rose token pairs meet 4.5:1 text contrast.',
      status: 'in_progress',
      priority: 'high',
      order: 2,
      assignee: elena._id,
      createdBy: elena._id,
      tags: ['design-system', 'a11y'],
      deadline: day(3),
    },
    {
      workspace: workspace._id,
      project: dsProj._id,
      taskKey: 'PDS-2',
      title: 'Publish interactive Figma token sync script',
      description: 'Generate Tailwind theme tokens directly from design JSON exports.',
      status: 'todo',
      priority: 'medium',
      order: 3,
      assignee: maya._id,
      createdBy: elena._id,
      tags: ['tokens', 'tooling'],
      deadline: day(12),
    },
    {
      workspace: workspace._id,
      project: dsProj._id,
      taskKey: 'PDS-3',
      title: 'Document micro-interaction spring curves for modals & drawers',
      description: 'Standardize Framer Motion transitions across SaaS surfaces.',
      status: 'completed',
      priority: 'low',
      order: 3,
      assignee: elena._id,
      createdBy: maya._id,
      tags: ['motion', 'docs'],
      deadline: day(-5),
      completedAt: day(-5),
    },
  ]);

  await Comment.create([
    {
      task: tasks[1]._id,
      workspace: workspace._id,
      author: liam._id,
      content: 'Socket room broadcast is emitting `task:moved` with order indices cleanly. Ready for frontend hookup!',
    },
    {
      task: tasks[1]._id,
      workspace: workspace._id,
      author: maya._id,
      content: 'Awesome — optimistic UI transition and rollback on 403 viewer error are now wired up.',
    },
    {
      task: tasks[2]._id,
      workspace: workspace._id,
      author: ownerUser._id,
      content: 'Love the dark mode tooltip contrast on the velocity chart. Let us ship this in v2.0.',
    },
  ]);

  await Activity.create([
    {
      workspace: workspace._id,
      project: webProj._id,
      task: tasks[0]._id,
      actor: liam._id,
      action: 'completed task',
      targetType: 'task',
      targetTitle: 'STR-1: Implement JWT session refresh & role-based workspace guards',
      details: 'Moved from Review to Completed',
    },
    {
      workspace: workspace._id,
      project: webProj._id,
      task: tasks[1]._id,
      actor: maya._id,
      action: 'moved task',
      targetType: 'task',
      targetTitle: 'STR-2: Build real-time Kanban drag-and-drop synchronization',
      details: 'Moved from To Do to In Progress',
    },
    {
      workspace: workspace._id,
      project: webProj._id,
      task: tasks[2]._id,
      actor: elena._id,
      action: 'submitted for review',
      targetType: 'task',
      targetTitle: 'STR-3: Design executive analytics dashboard with velocity charts',
      details: 'Moved from In Progress to Review',
    },
    {
      workspace: workspace._id,
      project: dsProj._id,
      actor: elena._id,
      action: 'created project',
      targetType: 'project',
      targetTitle: 'Prism Design System',
      details: 'Key: PDS',
    },
  ]);

  await Notification.create([
    {
      recipient: ownerUser._id,
      workspace: workspace._id,
      actor: elena._id,
      type: 'task_status',
      title: 'Task ready for review',
      message: 'Elena Rostova moved STR-3 "Design executive analytics dashboard" to Review.',
      link: `/tasks/${tasks[2]._id}`,
    },
    {
      recipient: ownerUser._id,
      workspace: workspace._id,
      actor: maya._id,
      type: 'comment',
      title: 'New comment on STR-2',
      message: 'Maya Chen commented on "Build real-time Kanban drag-and-drop synchronization".',
      link: `/tasks/${tasks[1]._id}`,
    },
  ]);

  return workspace;
}
