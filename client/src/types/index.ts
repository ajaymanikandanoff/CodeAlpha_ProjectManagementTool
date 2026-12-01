export type Role = 'owner' | 'admin' | 'member' | 'viewer';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';

export interface User {
  _id: string;
  name: string;
  email: string;
  jobTitle?: string;
  bio?: string;
  avatarColor: string;
  avatarUrl?: string;
  notificationPrefs?: {
    taskAssigned: boolean;
    comments: boolean;
    deadlines: boolean;
    statusChanges: boolean;
  };
  createdAt?: string;
}

export interface WorkspaceMember {
  user: User;
  role: Role;
  joinedAt: string;
}

export interface Workspace {
  _id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
  owner: string;
  members: WorkspaceMember[];
  projectCount?: number;
  taskCount?: number;
  myRole?: Role;
  createdAt: string;
}

export interface Project {
  _id: string;
  workspace: string;
  name: string;
  key: string;
  description: string;
  status: ProjectStatus;
  color: string;
  deadline: string | null;
  owner: User;
  members: User[];
  totalTasks?: number;
  completedTasks?: number;
  progress?: number;
  createdAt: string;
}

export interface Subtask {
  _id?: string;
  title: string;
  completed: boolean;
}

export interface Attachment {
  _id: string;
  filename: string;
  originalName: string;
  mimetype: string;
  size: number;
  url: string;
  uploadedAt: string;
}

export interface Task {
  _id: string;
  workspace: string;
  project: Project | { _id: string; name: string; key: string; color: string };
  taskKey: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  order: number;
  assignee: User | null;
  createdBy: User;
  tags: string[];
  deadline: string | null;
  subtasks: Subtask[];
  attachments: Attachment[];
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  _id: string;
  task: string;
  author: User;
  content: string;
  createdAt: string;
}

export interface ActivityItem {
  _id: string;
  workspace: string;
  project?: { _id: string; name: string; key: string; color: string } | null;
  task?: string | null;
  actor: User;
  action: string;
  targetType: string;
  targetTitle: string;
  details?: string;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  recipient: string;
  workspace?: string | null;
  actor?: User | null;
  type: string;
  title: string;
  message: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export interface WorkspaceAnalytics {
  summary: {
    totalProjects: number;
    activeProjects: number;
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    reviewTasks: number;
    todoTasks: number;
    overdueCount: number;
    dueSoonCount: number;
    completionRate: number;
    memberCount: number;
  };
  statusBreakdown: { name: string; key: string; value: number; color: string }[];
  priorityBreakdown: { name: string; value: number; color: string }[];
  velocity: { day: string; created: number; completed: number }[];
  memberWorkload: {
    user: User;
    role: Role;
    assignedCount: number;
    completedCount: number;
    inProgressCount: number;
  }[];
  upcomingDeadlines: Task[];
  projectStats: {
    _id: string;
    name: string;
    key: string;
    color: string;
    status: ProjectStatus;
    total: number;
    completed: number;
    progress: number;
  }[];
}
