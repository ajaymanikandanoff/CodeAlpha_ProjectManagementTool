import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { apiFetch } from '../../lib/api';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import type { Task, TaskPriority, TaskStatus } from '../../types';

interface CreateTaskModalProps {
  open: boolean;
  onClose: () => void;
  defaultProjectId?: string;
  defaultStatus?: TaskStatus;
  defaultDeadline?: string;
  onCreated?: (task: Task) => void;
}

export function CreateTaskModal({
  open,
  onClose,
  defaultProjectId,
  defaultStatus = 'todo',
  defaultDeadline = '',
  onCreated,
}: CreateTaskModalProps) {
  const { activeWorkspace, projects } = useWorkspace();
  const { toast } = useToast();

  const [projectId, setProjectId] = useState(defaultProjectId || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>(defaultStatus);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [assignee, setAssignee] = useState('');
  const [deadline, setDeadline] = useState(defaultDeadline);
  const [tagsInput, setTagsInput] = useState('');
  const [subtasks, setSubtasks] = useState<string[]>([]);
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setProjectId(defaultProjectId || projects[0]?._id || '');
      setTitle('');
      setDescription('');
      setStatus(defaultStatus);
      setPriority('medium');
      setAssignee('');
      setDeadline(defaultDeadline);
      setTagsInput('');
      setSubtasks([]);
      setSubtaskDraft('');
    }
  }, [open, defaultProjectId, defaultStatus, defaultDeadline, projects]);

  const addSubtaskDraft = () => {
    const trimmed = subtaskDraft.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [...prev, trimmed]);
    setSubtaskDraft('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !projectId) {
      toast('Please select a project first', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const data = await apiFetch<{ task: Task }>(
        `/api/workspaces/${activeWorkspace._id}/tasks`,
        {
          method: 'POST',
          body: JSON.stringify({
            projectId,
            title,
            description,
            status,
            priority,
            assignee: assignee || null,
            deadline: deadline || null,
            tags,
            subtasks: subtasks.map((s) => ({ title: s, completed: false })),
          }),
        }
      );
      toast('Task created', 'success', `${data.task.taskKey} added to board.`);
      onCreated?.(data.task);
      onClose();
    } catch (err: any) {
      toast('Failed to create task', 'error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create New Task" subtitle="Add a trackable work item to your project">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="task-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Task Title *
          </label>
          <input
            id="task-title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Implement OAuth2 callback handler"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="task-project" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Project *
            </label>
            <select
              id="task-project"
              required
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none focus:border-indigo-500"
            >
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="task-assignee" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Assignee
            </label>
            <select
              id="task-assignee"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none focus:border-indigo-500"
            >
              <option value="">Unassigned</option>
              {activeWorkspace?.members.map((m) => (
                <option key={m.user._id} value={m.user._id}>
                  {m.user.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="task-status" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Status
            </label>
            <select
              id="task-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none focus:border-indigo-500"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="review">Review</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div>
            <label htmlFor="task-priority" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Priority
            </label>
            <select
              id="task-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none focus:border-indigo-500"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <div>
            <label htmlFor="task-deadline" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Deadline
            </label>
            <input
              id="task-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="task-tags" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Tags (comma separated)
          </label>
          <input
            id="task-tags"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="frontend, auth, sprint-1"
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="task-subtask" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Initial Subtasks (optional)
          </label>
          <div className="flex gap-2">
            <input
              id="task-subtask"
              value={subtaskDraft}
              onChange={(e) => setSubtaskDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSubtaskDraft(); } }}
              placeholder="Add checklist item..."
              className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={addSubtaskDraft}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {subtasks.length > 0 && (
            <ul className="mt-2 space-y-1">
              {subtasks.map((s, idx) => (
                <li key={idx} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] text-xs">
                  <span>{s}</span>
                  <button
                    type="button"
                    aria-label="Remove subtask"
                    onClick={() => setSubtasks((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <label htmlFor="task-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Description
          </label>
          <textarea
            id="task-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe acceptance criteria and implementation notes..."
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow disabled:opacity-50"
          >
            {submitting ? 'Creating...' : 'Create Task'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
