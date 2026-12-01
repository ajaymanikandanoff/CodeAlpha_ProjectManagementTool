import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Plus,
  Search,
  Calendar,
  MessageSquare,
  Paperclip,
  CheckSquare,
  LayoutGrid,
  List,
  ArrowRight,
  GripVertical,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { Avatar } from '../ui/Avatar';
import { PriorityBadge, StatusBadge } from '../ui/Badge';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';
import { CreateTaskModal } from '../modals/CreateTaskModal';
import type { Task, TaskStatus } from '../../types';

const COLUMNS: { key: TaskStatus; label: string; dot: string; accent: string }[] = [
  { key: 'todo', label: 'To Do', dot: 'bg-slate-400', accent: 'border-t-slate-400' },
  { key: 'in_progress', label: 'In Progress', dot: 'bg-indigo-500', accent: 'border-t-indigo-500' },
  { key: 'review', label: 'Review', dot: 'bg-amber-500', accent: 'border-t-amber-500' },
  { key: 'completed', label: 'Completed', dot: 'bg-emerald-500', accent: 'border-t-emerald-500' },
];

interface KanbanBoardViewProps {
  fixedProjectId?: string;
}

export function KanbanBoardView({ fixedProjectId }: KanbanBoardViewProps) {
  const { activeWorkspace, projects } = useWorkspace();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [projectFilter, setProjectFilter] = useState(fixedProjectId || 'all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [createStatus, setCreateStatus] = useState<TaskStatus>('todo');
  const [createOpen, setCreateOpen] = useState(false);

  const canEdit = activeWorkspace?.myRole !== 'viewer';

  useEffect(() => {
    if (fixedProjectId) setProjectFilter(fixedProjectId);
  }, [fixedProjectId]);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearch(q);
  }, [searchParams]);

  const fetchTasks = useCallback(async () => {
    if (!activeWorkspace) {
      setTasks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch<{ tasks: Task[] }>(
        `/api/workspaces/${activeWorkspace._id}/tasks`
      );
      setTasks(data.tasks);
    } catch (err: any) {
      toast('Failed to load tasks', 'error', err.message);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, toast]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onCreated = (task: Task) => {
      setTasks((prev) => (prev.some((t) => t._id === task._id) ? prev : [task, ...prev]));
    };
    const onUpdated = (task: Task) => {
      setTasks((prev) => prev.map((t) => (t._id === task._id ? task : t)));
    };
    const onDeleted = ({ taskId }: { taskId: string }) => {
      setTasks((prev) => prev.filter((t) => t._id !== taskId));
    };

    socket.on('task:created', onCreated);
    socket.on('task:updated', onUpdated);
    socket.on('task:moved', onUpdated);
    socket.on('task:deleted', onDeleted);

    return () => {
      socket.off('task:created', onCreated);
      socket.off('task:updated', onUpdated);
      socket.off('task:moved', onUpdated);
      socket.off('task:deleted', onDeleted);
    };
  }, []);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const pId = typeof t.project === 'string' ? t.project : t.project?._id;
      if (projectFilter !== 'all' && pId !== projectFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (assigneeFilter !== 'all') {
        if (assigneeFilter === 'unassigned' && t.assignee) return false;
        if (assigneeFilter !== 'unassigned' && t.assignee?._id !== assigneeFilter) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const match =
          t.title.toLowerCase().includes(q) ||
          t.taskKey.toLowerCase().includes(q) ||
          t.description?.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [tasks, projectFilter, priorityFilter, assigneeFilter, search]);

  const moveTask = async (taskId: string, targetStatus: TaskStatus) => {
    if (!canEdit) {
      toast('Read-only access', 'error', 'Viewers cannot move tasks.');
      return;
    }
    const existing = tasks.find((t) => t._id === taskId);
    if (!existing || existing.status === targetStatus) return;

    const prevSnapshot = tasks;
    const nextOrder = filteredTasks.filter((t) => t.status === targetStatus).length;

    setTasks((prev) =>
      prev.map((t) =>
        t._id === taskId ? { ...t, status: targetStatus, order: nextOrder } : t
      )
    );

    try {
      const data = await apiFetch<{ task: Task }>(`/api/tasks/${taskId}/move`, {
        method: 'PATCH',
        body: JSON.stringify({ status: targetStatus, order: nextOrder }),
      });
      setTasks((prev) => prev.map((t) => (t._id === taskId ? data.task : t)));
    } catch (err: any) {
      setTasks(prevSnapshot);
      toast('Could not move task', 'error', err.message);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[480px]" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tasks..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-white/[0.05] outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          {!fixedProjectId && (
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-obsidian-850 border border-transparent focus:border-indigo-500 outline-none"
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-obsidian-850 border border-transparent focus:border-indigo-500 outline-none"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-obsidian-850 border border-transparent focus:border-indigo-500 outline-none"
          >
            <option value="all">All Members</option>
            <option value="unassigned">Unassigned</option>
            {activeWorkspace?.members.map((m) => (
              <option key={m.user._id} value={m.user._id}>
                {m.user.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-white/[0.05] p-1">
            <button
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-obsidian-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Board
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-obsidian-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
          </div>

          {canEdit && projects.length > 0 && (
            <button
              onClick={() => {
                setCreateStatus('todo');
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
            >
              <Plus className="w-3.5 h-3.5" /> Add Task
            </button>
          )}
        </div>
      </div>

      {/* Kanban Columns */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.key);
            const isOver = dragOverCol === col.key;

            return (
              <div
                key={col.key}
                data-status={col.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.key);
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
                  if (id) moveTask(id, col.key);
                  setDraggedTaskId(null);
                }}
                className={`rounded-2xl border border-t-4 ${col.accent} transition-colors min-h-[460px] flex flex-col ${
                  isOver
                    ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10'
                    : 'border-slate-200 dark:border-white/[0.08] bg-slate-100/60 dark:bg-obsidian-900/60'
                }`}
              >
                <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200/70 dark:border-white/[0.06]">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                      {col.label}
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-white dark:bg-white/[0.07] text-slate-600 dark:text-slate-300">
                      {colTasks.length}
                    </span>
                  </div>
                  {canEdit && projects.length > 0 && (
                    <button
                      onClick={() => {
                        setCreateStatus(col.key);
                        setCreateOpen(true);
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-white dark:hover:bg-white/10 transition-colors"
                      title={`Add task to ${col.label}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="p-3 space-y-2.5 flex-1">
                  {colTasks.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Drop tasks here
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const doneSubs = task.subtasks?.filter((s) => s.completed).length || 0;
                      const totalSubs = task.subtasks?.length || 0;
                      const isOverdue =
                        task.deadline &&
                        task.status !== 'completed' &&
                        new Date(task.deadline) < new Date();

                      return (
                        <motion.div
                          key={task._id}
                          layout
                          draggable={canEdit}
                          onDragStart={(e: any) => {
                            setDraggedTaskId(task._id);
                            e.dataTransfer?.setData('text/plain', task._id);
                          }}
                          className="group rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-850 p-3.5 shadow-sm hover:shadow-md hover:border-indigo-400/50 transition-all cursor-grab active:cursor-grabbing"
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-1.5">
                              <GripVertical className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                              <span className="font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                                {task.taskKey}
                              </span>
                            </div>
                            <PriorityBadge priority={task.priority} />
                          </div>

                          <Link
                            to={`/tasks/${task._id}`}
                            className="block text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 line-clamp-2 transition-colors"
                          >
                            {task.title}
                          </Link>

                          {task.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2.5">
                              {task.tags.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 dark:border-white/[0.06]">
                            <div className="flex items-center gap-2.5 text-[11px] text-slate-400">
                              {task.deadline && (
                                <span
                                  className={`inline-flex items-center gap-1 ${
                                    isOverdue ? 'text-rose-500 font-semibold' : ''
                                  }`}
                                >
                                  <Calendar className="w-3 h-3" />
                                  {new Date(task.deadline).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                  })}
                                </span>
                              )}
                              {totalSubs > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <CheckSquare className="w-3 h-3" />
                                  {doneSubs}/{totalSubs}
                                </span>
                              )}
                              {task.attachments?.length > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <Paperclip className="w-3 h-3" />
                                  {task.attachments.length}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {canEdit && (
                                <select
                                  aria-label={`Move ${task.taskKey}`}
                                  value={task.status}
                                  onChange={(e) => moveTask(task._id, e.target.value as TaskStatus)}
                                  className="text-[10px] bg-slate-100 dark:bg-white/[0.06] rounded-md px-1.5 py-0.5 outline-none text-slate-600 dark:text-slate-300"
                                >
                                  {COLUMNS.map((c) => (
                                    <option key={c.key} value={c.key}>
                                      {c.label}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {task.assignee && (
                                <Avatar
                                  name={task.assignee.name}
                                  color={task.assignee.avatarColor}
                                  size="xs"
                                />
                              )}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No matching tasks"
          description="Try clearing your filters or create a new task to get started."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/[0.08] text-xs uppercase text-slate-400">
                <th className="py-3.5 px-4">Key</th>
                <th className="py-3.5 px-4">Task</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Priority</th>
                <th className="py-3.5 px-4">Assignee</th>
                <th className="py-3.5 px-4">Deadline</th>
                <th className="py-3.5 px-4 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {filteredTasks.map((task) => (
                <tr key={task._id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {task.taskKey}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-white max-w-md truncate">
                    <Link to={`/tasks/${task._id}`} className="hover:underline">
                      {task.title}
                    </Link>
                  </td>
                  <td className="py-3 px-4">
                    {canEdit ? (
                      <select
                        value={task.status}
                        onChange={(e) => moveTask(task._id, e.target.value as TaskStatus)}
                        className="text-xs rounded-lg px-2 py-1 bg-slate-100 dark:bg-obsidian-850 outline-none"
                      >
                        {COLUMNS.map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <StatusBadge status={task.status} />
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <PriorityBadge priority={task.priority} />
                  </td>
                  <td className="py-3 px-4">
                    {task.assignee ? (
                      <div className="flex items-center gap-2">
                        <Avatar name={task.assignee.name} color={task.assignee.avatarColor} size="xs" />
                        <span className="text-xs">{task.assignee.name}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Unassigned</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500">
                    {task.deadline ? new Date(task.deadline).toLocaleDateString() : '—'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Link
                      to={`/tasks/${task._id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Details <ArrowRight className="w-3 h-3" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CreateTaskModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultProjectId={fixedProjectId}
        defaultStatus={createStatus}
        onCreated={(t) => setTasks((prev) => (prev.some((x) => x._id === t._id) ? prev : [t, ...prev]))}
      />
    </div>
  );
}
