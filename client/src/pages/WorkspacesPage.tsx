import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Plus, Layers, Edit3, Trash2, Users, FolderKanban, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { RoleBadge, ProjectStatusBadge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { CreateWorkspaceModal } from '../components/modals/CreateWorkspaceModal';
import type { Workspace } from '../types';

export function WorkspacesPage() {
  const { workspaceId } = useParams();
  const {
    workspaces,
    activeWorkspace,
    projects,
    loadingWorkspaces,
    setActiveWorkspaceId,
    refreshWorkspaces,
  } = useWorkspace();
  const { toast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingWs, setEditingWs] = useState<Workspace | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Workspace | null>(null);
  const [deleting, setDeleting] = useState(false);

  const focused = workspaceId
    ? workspaces.find((w) => w._id === workspaceId) || activeWorkspace
    : activeWorkspace;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/workspaces/${deleteTarget._id}`, { method: 'DELETE' });
      toast('Workspace deleted', 'success');
      setDeleteTarget(null);
      await refreshWorkspaces();
    } catch (err: any) {
      toast('Could not delete workspace', 'error', err.message);
    } finally {
      setDeleting(false);
    }
  };

  if (loadingWorkspaces && workspaces.length === 0) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-44" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl">Workspaces</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage dedicated team workspaces, roles, and project spaces.
          </p>
        </div>
        <button
          onClick={() => {
            setEditingWs(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow"
        >
          <Plus className="w-4 h-4" /> New Workspace
        </button>
      </div>

      {workspaces.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No workspaces yet"
          description="Create your first workspace to invite teammates and launch projects."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {workspaces.map((ws) => {
            const isSelected = focused?._id === ws._id;
            const canEdit = ws.myRole === 'owner' || ws.myRole === 'admin';
            const canDelete = ws.myRole === 'owner';

            return (
              <div
                key={ws._id}
                className={`rounded-2xl border p-5 bg-white dark:bg-obsidian-900 transition-all ${
                  isSelected
                    ? 'border-indigo-500 ring-1 ring-indigo-500/30'
                    : 'border-slate-200 dark:border-white/[0.08]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      style={{ backgroundColor: ws.color }}
                      className="w-10 h-10 rounded-xl text-white font-display font-bold flex items-center justify-center shrink-0"
                    >
                      {ws.name[0]?.toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-base truncate">{ws.name}</h3>
                      <div className="mt-0.5">
                        <RoleBadge role={ws.myRole || 'member'} />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {canEdit && (
                      <button
                        onClick={() => {
                          setEditingWs(ws);
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-white/5"
                        aria-label={`Edit ${ws.name}`}
                        title="Edit workspace"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => setDeleteTarget(ws)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                        aria-label={`Delete ${ws.name}`}
                        title="Delete workspace"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 line-clamp-2 min-h-[32px]">
                  {ws.description || 'Collaborative workspace for projects and tasks.'}
                </p>

                <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100 dark:border-white/[0.06]">
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <FolderKanban className="w-3.5 h-3.5" /> {ws.projectCount ?? 0}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {ws.members.length}
                    </span>
                  </div>

                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Active
                    </span>
                  ) : (
                    <button
                      onClick={() => setActiveWorkspaceId(ws._id)}
                      className="text-xs font-semibold text-indigo-500 hover:underline"
                    >
                      Switch to Workspace
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {focused && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display font-bold text-lg">{focused.name} — Summary</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Active members & linked projects
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/team"
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5"
              >
                Manage Members
              </Link>
              <Link
                to="/projects"
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white"
              >
                View Projects
              </Link>
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">Members</p>
            <div className="flex flex-wrap gap-3">
              {focused.members.map((m) => (
                <div
                  key={m.user._id}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.02]"
                >
                  <Avatar name={m.user.name} color={m.user.avatarColor} size="sm" />
                  <div>
                    <p className="text-xs font-semibold">{m.user.name}</p>
                    <p className="text-[10px] text-slate-400 capitalize">{m.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {focused._id === activeWorkspace?._id && projects.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">Linked Projects</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {projects.map((p) => (
                  <Link
                    key={p._id}
                    to={`/projects/${p._id}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/[0.08] hover:border-indigo-500/40 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-lg text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0"
                        style={{ backgroundColor: p.color }}
                      >
                        {p.key}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-400">{p.progress ?? 0}% complete</p>
                      </div>
                    </div>
                    <ProjectStatusBadge status={p.status} />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <CreateWorkspaceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingWorkspace={editingWs}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Workspace"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? All projects, tasks, and comments inside will be permanently removed.`}
      />
    </div>
  );
}
