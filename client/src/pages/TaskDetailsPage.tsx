import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckSquare,
  Paperclip,
  Plus,
  Send,
  Trash2,
  Upload,
  Download,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/ui/Avatar';
import { PriorityBadge, StatusBadge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { Comment, Role, Task, TaskPriority, TaskStatus } from '../types';

export function TaskDetailsPage() {
  const { taskId } = useParams<{ taskId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const { toast } = useToast();

  const [task, setTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [myRole, setMyRole] = useState<Role>('member');
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [commentText, setCommentText] = useState('');
  const [newSubtask, setNewSubtask] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const canEdit = myRole !== 'viewer';

  const loadTask = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const data = await apiFetch<{ task: Task; comments: Comment[]; myRole: Role }>(
        `/api/tasks/${taskId}`
      );
      setTask(data.task);
      setTitle(data.task.title);
      setDescription(data.task.description || '');
      setComments(data.comments);
      setMyRole(data.myRole);
    } catch (err: any) {
      toast('Task not found', 'error', err.message);
      navigate('/board');
    } finally {
      setLoading(false);
    }
  }, [taskId, navigate, toast]);

  useEffect(() => {
    loadTask();
  }, [loadTask]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket || !taskId) return;

    const onUpdated = (updated: Task) => {
      if (updated._id === taskId) {
        setTask(updated);
        setTitle(updated.title);
        setDescription(updated.description || '');
      }
    };
    const onCommentCreated = (payload: { taskId: string; comment: Comment }) => {
      if (payload.taskId === taskId) {
        setComments((prev) =>
          prev.some((c) => c._id === payload.comment._id) ? prev : [...prev, payload.comment]
        );
      }
    };
    const onCommentDeleted = (payload: { taskId: string; commentId: string }) => {
      if (payload.taskId === taskId) {
        setComments((prev) => prev.filter((c) => c._id !== payload.commentId));
      }
    };

    socket.on('task:updated', onUpdated);
    socket.on('task:moved', onUpdated);
    socket.on('comment:created', onCommentCreated);
    socket.on('comment:deleted', onCommentDeleted);

    return () => {
      socket.off('task:updated', onUpdated);
      socket.off('task:moved', onUpdated);
      socket.off('comment:created', onCommentCreated);
      socket.off('comment:deleted', onCommentDeleted);
    };
  }, [taskId]);

  const patchTask = async (updates: Record<string, any>) => {
    if (!task || !canEdit) return;
    setSaving(true);
    try {
      const data = await apiFetch<{ task: Task }>(`/api/tasks/${task._id}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      setTask(data.task);
      toast('Task updated', 'success');
    } catch (err: any) {
      toast('Update failed', 'error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !newSubtask.trim() || !canEdit) return;
    const nextSubs = [...(task.subtasks || []), { title: newSubtask.trim(), completed: false }];
    setNewSubtask('');
    await patchTask({ subtasks: nextSubs });
  };

  const toggleSubtask = async (index: number) => {
    if (!task || !canEdit) return;
    const nextSubs = task.subtasks.map((s, i) =>
      i === index ? { ...s, completed: !s.completed } : s
    );
    await patchTask({ subtasks: nextSubs });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !task) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const data = await apiFetch<{ task: Task }>(`/api/tasks/${task._id}/attachments`, {
        method: 'POST',
        body: form,
      });
      setTask(data.task);
      toast('Attachment uploaded', 'success', file.name);
    } catch (err: any) {
      toast('Upload failed', 'error', err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !commentText.trim()) return;
    try {
      const data = await apiFetch<{ comment: Comment }>(`/api/tasks/${task._id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: commentText }),
      });
      setComments((prev) =>
        prev.some((c) => c._id === data.comment._id) ? prev : [...prev, data.comment]
      );
      setCommentText('');
    } catch (err: any) {
      toast('Failed to post comment', 'error', err.message);
    }
  };

  const handleDeleteTask = async () => {
    if (!task) return;
    try {
      await apiFetch(`/api/tasks/${task._id}`, { method: 'DELETE' });
      toast('Task deleted', 'success');
      navigate('/board');
    } catch (err: any) {
      toast('Delete failed', 'error', err.message);
    }
  };

  if (loading || !task) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/board"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-500"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Board
        </Link>
        {canEdit && (
          <button
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-500 border border-rose-500/30 hover:bg-rose-500/10"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Task
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Main Editor */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-500">
                {task.taskKey}
              </span>
              <StatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
            </div>

            <input
              disabled={!canEdit}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => {
                if (title.trim() && title !== task.title) patchTask({ title });
              }}
              className="w-full font-display font-bold text-xl sm:text-2xl bg-transparent outline-none focus:ring-2 focus:ring-indigo-500/30 rounded-lg px-1 -mx-1"
            />

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                Description
              </label>
              <textarea
                disabled={!canEdit}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add implementation details, links, or acceptance criteria..."
                className="w-full p-3.5 text-sm rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] outline-none focus:border-indigo-500"
              />
              {canEdit && description !== (task.description || '') && (
                <button
                  disabled={saving}
                  onClick={() => patchTask({ description })}
                  className="mt-2 px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
                >
                  Save Description
                </button>
              )}
            </div>

            {/* Subtasks */}
            <div className="pt-4 border-t border-slate-100 dark:border-white/[0.06]">
              <h3 className="text-sm font-display font-bold flex items-center gap-2 mb-3">
                <CheckSquare className="w-4 h-4 text-indigo-500" /> Subtasks (
                {task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length})
              </h3>
              <div className="space-y-2 mb-3">
                {task.subtasks.map((sub, i) => (
                  <label
                    key={sub._id || i}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={sub.completed}
                      onChange={() => toggleSubtask(i)}
                      className="rounded text-indigo-600"
                    />
                    <span className={`text-sm ${sub.completed ? 'line-through text-slate-400' : ''}`}>
                      {sub.title}
                    </span>
                  </label>
                ))}
              </div>
              {canEdit && (
                <form onSubmit={handleAddSubtask} className="flex gap-2">
                  <input
                    value={newSubtask}
                    onChange={(e) => setNewSubtask(e.target.value)}
                    placeholder="Add a checklist item..."
                    className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 dark:bg-white/10 text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </form>
              )}
            </div>

            {/* Attachments */}
            <div className="pt-4 border-t border-slate-100 dark:border-white/[0.06]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-display font-bold flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-indigo-500" /> Attachments ({task.attachments.length})
                </h3>
                {canEdit && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5">
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? 'Uploading...' : 'Upload File'}
                    <input type="file" className="hidden" onChange={handleFileUpload} />
                  </label>
                )}
              </div>
              {task.attachments.length === 0 ? (
                <p className="text-xs text-slate-400">No files attached yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {task.attachments.map((att) => (
                    <div
                      key={att._id}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.02]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{att.originalName}</p>
                        <p className="text-[10px] text-slate-400">{Math.round(att.size / 1024)} KB</p>
                      </div>
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-lg text-indigo-500 hover:bg-indigo-500/10"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Comments Thread */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6">
            <h3 className="font-display font-bold text-base mb-4">Comments ({comments.length})</h3>
            <div className="space-y-4 mb-5">
              {comments.length === 0 ? (
                <p className="text-xs text-slate-400">No comments yet. Start the discussion below.</p>
              ) : (
                comments.map((c) => (
                  <div key={c._id} className="flex items-start gap-3">
                    <Avatar name={c.author.name} color={c.author.avatarColor} size="sm" />
                    <div className="flex-1 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-100 dark:border-white/[0.06] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{c.author.name}</span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(c.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 mt-1 whitespace-pre-wrap">
                        {c.content}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {canEdit && (
              <form onSubmit={handleAddComment} className="flex items-center gap-2.5">
                {user && <Avatar name={user.name} color={user.avatarColor} size="sm" />}
                <input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  <Send className="w-3.5 h-3.5" /> Post
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Right Metadata Sidebar */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-5 space-y-4">
            <h3 className="font-display font-bold text-sm">Task Properties</h3>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Status</label>
              <select
                disabled={!canEdit}
                value={task.status}
                onChange={(e) => patchTask({ status: e.target.value as TaskStatus })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none"
              >
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="review">Review</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Priority</label>
              <select
                disabled={!canEdit}
                value={task.priority}
                onChange={(e) => patchTask({ priority: e.target.value as TaskPriority })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Assignee</label>
              <select
                disabled={!canEdit}
                value={task.assignee?._id || ''}
                onChange={(e) => patchTask({ assignee: e.target.value || null })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none"
              >
                <option value="">Unassigned</option>
                {activeWorkspace?.members.map((m) => (
                  <option key={m.user._id} value={m.user._id}>
                    {m.user.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1 flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Deadline
              </label>
              <input
                type="date"
                disabled={!canEdit}
                value={task.deadline ? task.deadline.slice(0, 10) : ''}
                onChange={(e) => patchTask({ deadline: e.target.value || null })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] text-xs text-slate-400 space-y-1">
              <p>Created by: {task.createdBy?.name}</p>
              <p>Updated: {new Date(task.updatedAt).toLocaleString()}</p>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteTask}
        title="Delete Task"
        description={`Are you sure you want to permanently delete ${task.taskKey}?`}
      />
    </div>
  );
}
