import React from 'react';
import type { ProjectStatus, Role, TaskPriority, TaskStatus } from '../../types';

const PRIORITY_STYLE: Record<TaskPriority, { label: string; cls: string }> = {
  low: {
    label: 'Low',
    cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
  medium: {
    label: 'Medium',
    cls: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300 border-sky-200 dark:border-sky-500/20',
  },
  high: {
    label: 'High',
    cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/20',
  },
  urgent: {
    label: 'Urgent',
    cls: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300 border-rose-200 dark:border-rose-500/20',
  },
};

const TASK_STATUS_STYLE: Record<TaskStatus, { label: string; cls: string; dot: string }> = {
  todo: {
    label: 'To Do',
    cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800/80 dark:text-slate-300',
    dot: 'bg-slate-400',
  },
  in_progress: {
    label: 'In Progress',
    cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
    dot: 'bg-indigo-500',
  },
  review: {
    label: 'Review',
    cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  completed: {
    label: 'Completed',
    cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
};

const PROJECT_STATUS_STYLE: Record<ProjectStatus, { label: string; cls: string }> = {
  planning: { label: 'Planning', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  on_hold: { label: 'On Hold', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  completed: { label: 'Completed', cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
};

const ROLE_STYLE: Record<Role, string> = {
  owner: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
  admin: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  member: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  viewer: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
};

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const s = PRIORITY_STYLE[priority] || PRIORITY_STYLE.medium;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border ${s.cls}`}>
      {s.label}
    </span>
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  const s = TASK_STATUS_STYLE[status] || TASK_STATUS_STYLE.todo;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-full ${s.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const s = PROJECT_STATUS_STYLE[status] || PROJECT_STATUS_STYLE.active;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded-full ${s.cls}`}>
      {s.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md capitalize ${ROLE_STYLE[role]}`}>
      {role}
    </span>
  );
}
