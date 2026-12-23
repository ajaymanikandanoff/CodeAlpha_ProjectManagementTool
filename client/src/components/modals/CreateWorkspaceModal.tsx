import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { apiFetch } from '../../lib/api';
import { ACCENT_COLORS } from '../../lib/constants';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import type { Workspace } from '../../types';

interface CreateWorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  editingWorkspace?: Workspace | null;
}

export function CreateWorkspaceModal({
  open,
  onClose,
  editingWorkspace,
}: CreateWorkspaceModalProps) {
  const { refreshWorkspaces, setActiveWorkspaceId } = useWorkspace();
  const { toast } = useToast();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#4F46E5');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (editingWorkspace) {
      setName(editingWorkspace.name);
      setDescription(editingWorkspace.description || '');
      setColor(editingWorkspace.color || '#4F46E5');
    } else {
      setName('');
      setDescription('');
      setColor('#4F46E5');
    }
  }, [editingWorkspace, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingWorkspace) {
        await apiFetch(`/api/workspaces/${editingWorkspace._id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name, description, color }),
        });
        toast('Workspace updated', 'success');
      } else {
        const data = await apiFetch<{ workspace: Workspace }>('/api/workspaces', {
          method: 'POST',
          body: JSON.stringify({ name, description, color }),
        });
        setActiveWorkspaceId(data.workspace._id);
        toast('Workspace created', 'success');
      }
      await refreshWorkspaces();
      onClose();
    } catch (err: any) {
      toast('Error saving workspace', 'error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingWorkspace ? 'Edit Workspace' : 'Create Workspace'}
      subtitle="Organize projects, team members, and analytics"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="ws-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Workspace Name *
          </label>
          <input
            id="ws-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Acme Engineering"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label htmlFor="ws-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Description
          </label>
          <textarea
            id="ws-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this workspace for?"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <p className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Brand Accent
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
            {submitting ? 'Saving...' : editingWorkspace ? 'Save Changes' : 'Create Workspace'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
