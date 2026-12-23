import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Avatar } from '../ui/Avatar';
import { apiFetch } from '../../lib/api';
import { ACCENT_COLORS } from '../../lib/constants';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import type { Project, ProjectStatus } from '../../types';

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  editingProject?: Project | null;
  onSaved?: (project: Project) => void;
}

export function CreateProjectModal({
  open,
  onClose,
  editingProject,
  onSaved,
}: CreateProjectModalProps) {
  const { activeWorkspace, refreshProjects } = useWorkspace();
  const { toast } = useToast();

  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [color, setColor] = useState('#4F46E5');
  const [deadline, setDeadline] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (editingProject) {
      setName(editingProject.name);
      setKey(editingProject.key);
      setDescription(editingProject.description || '');
      setStatus(editingProject.status);
      setColor(editingProject.color || '#4F46E5');
      setDeadline(editingProject.deadline ? editingProject.deadline.slice(0, 10) : '');
      setMemberIds(editingProject.members.map((m) => m._id));
    } else {
      setName('');
      setKey('');
      setDescription('');
      setStatus('active');
      setColor('#4F46E5');
      setDeadline('');
      setMemberIds(activeWorkspace?.members.map((m) => m.user._id) || []);
    }
  }, [editingProject, open, activeWorkspace]);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!editingProject) {
      const autoKey = val
        .replace(/[^a-zA-Z0-9 ]/g, '')
        .split(' ')
        .filter(Boolean)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 4);
      if (autoKey.length >= 2) setKey(autoKey);
    }
  };

  const toggleMember = (uid: string) => {
    setMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace) return;
    setSubmitting(true);
    try {
      const payload = {
        name,
        key: key.toUpperCase(),
        description,
        status,
        color,
        deadline: deadline || null,
        members: memberIds,
      };
      const data = editingProject
        ? await apiFetch<{ project: Project }>(`/api/projects/${editingProject._id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiFetch<{ project: Project }>(
            `/api/workspaces/${activeWorkspace._id}/projects`,
            {
              method: 'POST',
              body: JSON.stringify(payload),
            }
          );

      toast(editingProject ? 'Project updated' : 'Project created', 'success');
      await refreshProjects();
      onSaved?.(data.project);
      onClose();
    } catch (err: any) {
      toast('Error saving project', 'error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingProject ? 'Edit Project' : 'Create New Project'}
      subtitle={activeWorkspace ? `Workspace: ${activeWorkspace.name}` : undefined}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label htmlFor="proj-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Project Name *
            </label>
            <input
              id="proj-name"
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Growth Analytics Engine"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label htmlFor="proj-key" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Key *
            </label>
            <input
              id="proj-key"
              required
              disabled={Boolean(editingProject)}
              maxLength={8}
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="GAE"
              className="w-full px-3.5 py-2.5 text-sm font-mono uppercase rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="proj-status" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Status
            </label>
            <select
              id="proj-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none focus:border-indigo-500"
            >
              <option value="planning">Planning</option>
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          <div>
            <label htmlFor="proj-deadline" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Target Deadline
            </label>
            <input
              id="proj-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div>
          <p className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Accent Color
          </p>
          <div className="flex items-center gap-2.5">
            {ACCENT_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                aria-label={`Select ${c.label} accent`}
                aria-pressed={color === c.hex}
                onClick={() => setColor(c.hex)}
                style={{ backgroundColor: c.hex }}
                className={`w-7 h-7 rounded-full transition-transform ${
                  color === c.hex ? 'ring-2 ring-offset-2 ring-indigo-500 scale-110 dark:ring-offset-obsidian-900' : ''
                }`}
              />
            ))}
          </div>
        </div>

        {activeWorkspace && activeWorkspace.members.length > 0 && (
          <div>
            <p className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Project Team ({memberIds.length} selected)
            </p>
            <div className="flex flex-wrap gap-2">
              {activeWorkspace.members.map((m) => {
                const selected = memberIds.includes(m.user._id);
                return (
                  <button
                    key={m.user._id}
                    type="button"
                    onClick={() => toggleMember(m.user._id)}
                    aria-pressed={selected}
                    className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Avatar name={m.user.name} color={m.user.avatarColor} size="xs" />
                    <span>{m.user.name}</span>
                    {selected && <Check className="w-3 h-3 text-indigo-500" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="proj-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Description
          </label>
          <textarea
            id="proj-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Project goals, deliverables, and timeline notes..."
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow disabled:opacity-50"
          >
            {submitting ? 'Saving...' : editingProject ? 'Save Changes' : 'Create Project'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
