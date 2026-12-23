import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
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
  RotateCcw,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { connectSocket, getSocket } from '../../lib/socket';
import { toLocalDateKey } from '../../lib/constants';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { Avatar } from '../ui/Avatar';
import { PriorityBadge, StatusBadge } from '../ui/Badge';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';
import { CreateTaskModal } from '../modals/CreateTaskModal';
import type { Task, TaskPriority, TaskStatus } from '../../types';

const COLUMNS: { key: TaskStatus; label: string; dot: string; accent: string }[] = [
  { key: 'todo', label: 'To Do', dot: 'bg-slate-400', accent: 'border-t-slate-400' },
  { key: 'in_progress', label: 'In Progress', dot: 'bg-indigo-500', accent: 'border-t-indigo-500' },
  { key: 'review', label: 'Review', dot: 'bg-amber-500', accent: 'border-t-amber-500' },
  { key: 'completed', label: 'Completed', dot: 'bg-emerald-500', accent: 'border-t-emerald-500' },
];

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

interface KanbanBoardViewProps {
  fixedProjectId?: string;
}

function TaskCardContent({
  task,
  canEdit,
  onMoveStatus,
  dragHandleProps,
  isDraggingOverlay = false,
}: {
  task: Task;
  canEdit: boolean;
  onMoveStatus?: (taskId: string, target: TaskStatus) => void;
  dragHandleProps?: Record<string, any>;
  isDraggingOverlay?: boolean;
}) {
  const proj = typeof task.project === 'object' ? task.project : null;
  const doneSubs = task.subtasks?.filter((s) => s.completed).length || 0;
  const totalSubs = task.subtasks?.length || 0;
  const isOverdue =
    task.deadline && task.status !== 'completed' && new Date(task.deadline) < new Date();

  return (
    <div
      className={`group rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-3.5 shadow-sm transition-all ${
        isDraggingOverlay ? 'shadow-2xl ring-2 ring-indigo-500 rotate-1' : 'hover:border-indigo-500/40'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {proj && (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: proj.color }}
            />
          )}
          <span className="font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
            {task.taskKey}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <PriorityBadge priority={task.priority} />
          {canEdit && dragHandleProps && (
            <button
              type="button"
              {...dragHandleProps}
              aria-label={`Drag ${task.taskKey}`}
              className="p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing opacity-60 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity touch-none"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <Link
        to={`/tasks/${task._id}`}
        className="block text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors line-clamp-2"
      >
        {task.title}
      </Link>

      {task.tags?.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2">
          {task.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.5 text-[10px] rounded bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-white/[0.06] text-[11px] text-slate-400">
        <div className="flex items-center gap-2.5">
          {task.deadline && (
            <span className={`inline-flex items-center gap-1 ${isOverdue ? 'text-rose-500 font-semibold' : ''}`}>
              <Calendar className="w-3 h-3" />
              {new Date(task.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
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
          {canEdit && onMoveStatus && (
            <select
              aria-label={`Move ${task.taskKey} status`}
              value={task.status}
              onChange={(e) => onMoveStatus(task._id, e.target.value as TaskStatus)}
              className="text-[10px] bg-slate-100 dark:bg-obsidian-850 rounded px-1.5 py-0.5 text-slate-600 dark:text-slate-300 outline-none"
            >
              {COLUMNS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          )}
          {task.assignee && (
            <Avatar name={task.assignee.name} color={task.assignee.avatarColor} size="xs" />
          )}
        </div>
      </div>
    </div>
  );
}

function SortableTaskCard({
  task,
  canEdit,
  onMoveStatus,
}: {
  task: Task;
  canEdit: boolean;
  onMoveStatus: (taskId: string, target: TaskStatus) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task._id,
    disabled: !canEdit,
    data: { type: 'task', status: task.status },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <TaskCardContent
        task={task}
        canEdit={canEdit}
        onMoveStatus={onMoveStatus}
        dragHandleProps={canEdit ? { ...attributes, ...listeners } : undefined}
      />
    </div>
  );
}

function DroppableColumn({
  col,
  tasks,
  canEdit,
  projectsAvailable,
  onAddTask,
  onMoveStatus,
  isOverColumn,
}: {
  col: (typeof COLUMNS)[number];
  tasks: Task[];
  canEdit: boolean;
  projectsAvailable: boolean;
  onAddTask: () => void;
  onMoveStatus: (taskId: string, target: TaskStatus) => void;
  isOverColumn: boolean;
}) {
  const { setNodeRef } = useDroppable({ id: col.key, data: { type: 'column', status: col.key } });

  return (
    <div
      ref={setNodeRef}
      data-status={col.key}
      className={`rounded-2xl border border-t-4 ${col.accent} transition-colors min-h-[460px] flex flex-col ${
        isOverColumn
          ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10'
          : 'border-slate-200 dark:border-white/[0.08] bg-slate-100/60 dark:bg-obsidian-900/60'
      }`}
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.06]">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${col.dot}`} />
          <h3 className="font-display font-bold text-sm">{col.label}</h3>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-obsidian-850 text-slate-500 dark:text-slate-300 border border-slate-200/70 dark:border-white/10">
            {tasks.length}
          </span>
        </div>
        {canEdit && projectsAvailable && (
          <button
            onClick={onAddTask}
            aria-label={`Add task to ${col.label}`}
            className="p-1 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-white dark:hover:bg-white/5"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>

      <SortableContext items={tasks.map((t) => t._id)} strategy={verticalListSortingStrategy}>
        <div className="p-3 space-y-2.5 flex-1">
          {tasks.map((t) => (
            <SortableTaskCard
              key={t._id}
              task={t}
              canEdit={canEdit}
              onMoveStatus={onMoveStatus}
            />
          ))}
          {tasks.length === 0 && (
            <div className="h-24 rounded-xl border border-dashed border-slate-300/80 dark:border-white/10 flex items-center justify-center text-xs text-slate-400">
              Drop tasks here
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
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
  const [dueFilter, setDueFilter] = useState<'all' | 'overdue' | 'due_soon' | 'no_deadline'>('all');
  const [sortBy, setSortBy] = useState<'manual' | 'priority' | 'deadline' | 'newest'>('manual');
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<TaskStatus | null>(null);
  const [createStatus, setCreateStatus] = useState<TaskStatus>('todo');
  const [createOpen, setCreateOpen] = useState(false);

  const canEdit = activeWorkspace?.myRole !== 'viewer';
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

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
    const socket = getSocket() || connectSocket();
    if (!socket) return;

    const onCreated = (task: Task) => {
      setTasks((prev) => (prev.some((t) => t._id === task._id) ? prev : [...prev, task]));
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
  }, [activeWorkspace?._id]);

  const filteredTasks = useMemo(() => {
    const now = Date.now();
    const inThreeDays = now + 3 * 24 * 60 * 60 * 1000;

    const list = tasks.filter((t) => {
      const pId = typeof t.project === 'string' ? t.project : t.project?._id;
      if (projectFilter !== 'all' && pId !== projectFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (assigneeFilter !== 'all') {
        if (assigneeFilter === 'unassigned' && t.assignee) return false;
        if (assigneeFilter !== 'unassigned' && t.assignee?._id !== assigneeFilter) return false;
      }
      if (dueFilter !== 'all') {
        if (dueFilter === 'no_deadline' && t.deadline) return false;
        if (dueFilter === 'overdue') {
          if (!t.deadline || t.status === 'completed' || new Date(t.deadline).getTime() >= now) return false;
        }
        if (dueFilter === 'due_soon') {
          if (!t.deadline || t.status === 'completed') return false;
          const time = new Date(t.deadline).getTime();
          if (time < now || time > inThreeDays) return false;
        }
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

    return [...list].sort((a, b) => {
      if (sortBy === 'priority') return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (sortBy === 'deadline') {
        if (!a.deadline && !b.deadline) return 0;
        if (!a.deadline) return 1;
        if (!b.deadline) return -1;
        return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      }
      if (sortBy === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return (a.order ?? 0) - (b.order ?? 0);
    });
  }, [tasks, projectFilter, priorityFilter, assigneeFilter, dueFilter, search, sortBy]);

  const moveTaskToStatus = async (taskId: string, targetStatus: TaskStatus, orderedIds?: string[]) => {
    if (!canEdit) {
      toast('Read-only access', 'error', 'Viewers cannot move tasks.');
      return;
    }
    const existing = tasks.find((t) => t._id === taskId);
    if (!existing) return;

    const prevSnapshot = tasks;
    const nextOrder = orderedIds
      ? orderedIds.indexOf(taskId)
      : tasks.filter((t) => t.status === targetStatus && t._id !== taskId).length;

    setTasks((prev) => {
      const updated = prev.map((t) => {
        if (t._id === taskId) return { ...t, status: targetStatus, order: nextOrder };
        if (orderedIds && orderedIds.includes(t._id)) {
          return { ...t, status: targetStatus, order: orderedIds.indexOf(t._id) };
        }
        return t;
      });
      return updated;
    });

    try {
      const data = await apiFetch<{ task: Task }>(`/api/tasks/${taskId}/move`, {
        method: 'PATCH',
        body: JSON.stringify({ status: targetStatus, order: nextOrder, orderedIds }),
      });
      setTasks((prev) => prev.map((t) => (t._id === taskId ? data.task : t)));
    } catch (err: any) {
      setTasks(prevSnapshot);
      toast('Could not move task', 'error', err.message);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveTaskId(String(event.active.id));
  };

  const handleDragOver = (event: DragOverEvent) => {
    const over = event.over;
    if (!over) {
      setOverColumn(null);
      return;
    }
    const overData = over.data.current;
    if (overData?.type === 'column') {
      setOverColumn(overData.status as TaskStatus);
    } else if (overData?.type === 'task') {
      setOverColumn(overData.status as TaskStatus);
    } else {
      setOverColumn(null);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTaskId(null);
    setOverColumn(null);
    const { active, over } = event;
    if (!over || !canEdit) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    const activeTask = tasks.find((t) => t._id === activeId);
    if (!activeTask) return;

    const overData = over.data.current;
    const targetStatus: TaskStatus =
      overData?.type === 'column'
        ? (overData.status as TaskStatus)
        : (overData?.status as TaskStatus) || activeTask.status;

    const colTasks = filteredTasks.filter((t) => t.status === targetStatus);

    if (activeTask.status === targetStatus) {
      const oldIndex = colTasks.findIndex((t) => t._id === activeId);
      const newIndex = colTasks.findIndex((t) => t._id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;
      const reordered = arrayMove(colTasks, oldIndex, newIndex);
      moveTaskToStatus(activeId, targetStatus, reordered.map((t) => t._id));
    } else {
      const withoutActive = colTasks.filter((t) => t._id !== activeId);
      const insertIndex = overData?.type === 'task'
        ? Math.max(0, withoutActive.findIndex((t) => t._id === overId))
        : withoutActive.length;
      const nextCol = [
        ...withoutActive.slice(0, insertIndex),
        activeTask,
        ...withoutActive.slice(insertIndex),
      ];
      moveTaskToStatus(activeId, targetStatus, nextCol.map((t) => t._id));
    }
  };

  const hasActiveFilters =
    (!fixedProjectId && projectFilter !== 'all') ||
    priorityFilter !== 'all' ||
    assigneeFilter !== 'all' ||
    dueFilter !== 'all' ||
    search.trim() !== '';

  const resetFilters = () => {
    setSearch('');
    if (!fixedProjectId) setProjectFilter('all');
    setPriorityFilter('all');
    setAssigneeFilter('all');
    setDueFilter('all');
    setSortBy('manual');
  };

  const activeTask = activeTaskId ? tasks.find((t) => t._id === activeTaskId) || null : null;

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
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[180px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tasks..."
              aria-label="Filter tasks"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-white/[0.05] outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          {!fixedProjectId && (
            <select
              aria-label="Filter by project"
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
            aria-label="Filter by priority"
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
            aria-label="Filter by assignee"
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

          <select
            aria-label="Filter by deadline"
            value={dueFilter}
            onChange={(e) => setDueFilter(e.target.value as any)}
            className="px-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-obsidian-850 border border-transparent focus:border-indigo-500 outline-none"
          >
            <option value="all">Any Deadline</option>
            <option value="overdue">Overdue</option>
            <option value="due_soon">Due within 3d</option>
            <option value="no_deadline">No Deadline</option>
          </select>

          <select
            aria-label="Sort tasks"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-obsidian-850 border border-transparent focus:border-indigo-500 outline-none"
          >
            <option value="manual">Sort: Board Order</option>
            <option value="priority">Sort: Priority</option>
            <option value="deadline">Sort: Deadline</option>
            <option value="newest">Sort: Newest</option>
          </select>

          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 rounded-xl"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          )}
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

      {hasActiveFilters && filteredTasks.length === 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-700 dark:text-amber-300">
          <span>No tasks match your active filters.</span>
          <button onClick={resetFilters} className="font-bold underline">Clear all filters</button>
        </div>
      )}

      {viewMode === 'kanban' ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={() => { setActiveTaskId(null); setOverColumn(null); }}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            {COLUMNS.map((col) => {
              const colTasks = filteredTasks.filter((t) => t.status === col.key);
              return (
                <DroppableColumn
                  key={col.key}
                  col={col}
                  tasks={colTasks}
                  canEdit={canEdit}
                  projectsAvailable={projects.length > 0}
                  onAddTask={() => {
                    setCreateStatus(col.key);
                    setCreateOpen(true);
                  }}
                  onMoveStatus={(id, status) => moveTaskToStatus(id, status)}
                  isOverColumn={overColumn === col.key}
                />
              );
            })}
          </div>
          <DragOverlay>
            {activeTask ? (
              <div className="w-[300px]">
                <TaskCardContent task={activeTask} canEdit={false} isDraggingOverlay />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No tasks match your filters"
          description="Try clearing filters or create a new task to populate this board."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/[0.08] text-xs uppercase text-slate-400">
                <th className="py-3.5 px-4">Key</th>
                <th className="py-3.5 px-4">Title</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Priority</th>
                <th className="py-3.5 px-4">Assignee</th>
                <th className="py-3.5 px-4">Deadline</th>
                <th className="py-3.5 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {filteredTasks.map((t) => (
                <tr key={t._id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-indigo-500">
                    {t.taskKey}
                  </td>
                  <td className="py-3 px-4 font-medium max-w-xs truncate">{t.title}</td>
                  <td className="py-3 px-4">
                    <StatusBadge status={t.status} />
                  </td>
                  <td className="py-3 px-4">
                    <PriorityBadge priority={t.priority} />
                  </td>
                  <td className="py-3 px-4">
                    {t.assignee ? (
                      <div className="flex items-center gap-2">
                        <Avatar name={t.assignee.name} color={t.assignee.avatarColor} size="xs" />
                        <span className="text-xs">{t.assignee.name}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Unassigned</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500">
                    {t.deadline ? toLocalDateKey(t.deadline) : '—'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Link
                      to={`/tasks/${t._id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-500 hover:underline"
                    >
                      Open <ArrowRight className="w-3 h-3" />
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
        onCreated={(task) =>
          setTasks((prev) => (prev.some((t) => t._id === task._id) ? prev : [...prev, task]))
        }
      />
    </div>
  );
}
