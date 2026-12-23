import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, FolderKanban, Calendar, ArrowRight, Edit3, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { ProjectStatusBadge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Skeleton } from '../components/ui/Skeleton';
import { CreateProjectModal } from '../components/modals/CreateProjectModal';
import type { Project } from '../types';

export function ProjectsPage() {
  const { activeWorkspace, projects, loadingWorkspaces, refreshProjects } = useWorkspace();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = activeWorkspace?.myRole !== 'viewer';
  const canDelete = activeWorkspace?.myRole === 'owner' || activeWorkspace?.myRole === 'admin';

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.key.toLowerCase().includes(q) ||
          p.description?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [projects, search, statusFilter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/projects/${deleteTarget._id}`, { method: 'DELETE' });
      toast('Project deleted', 'success');
      setDeleteTarget(null);
      await refreshProjects();
    } catch (err: any) {
      toast('Failed to delete project', 'error', err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl">Projects</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track milestones, progress, and team deliverables in {activeWorkspace?.name || 'your workspace'}.
          </p>
        </div>
        {canCreate && activeWorkspace && (
          <button
            onClick={() => {
              setEditingProject(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow"
          >
            <Plus className="w-4 h-4" /> New Project
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name or key..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-white/[0.05] outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-obsidian-850 outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="planning">Planning</option>
          <option value="active">Active</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      {loadingWorkspaces && projects.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-52" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description="Create a new project to start organizing tasks on Kanban boards and calendars."
          action={
            canCreate && activeWorkspace ? (
              <button
                onClick={() => {
                  setEditingProject(null);
                  setModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Create Project
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((p) => (
            <div
              key={p._id}
              className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-5 flex flex-col justify-between hover:border-indigo-500/40 transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl text-white font-mono text-xs font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: p.color }}
                    >
                      {p.key}
                    </span>
                    <div className="min-w-0">
                      <Link
                        to={`/projects/${p._id}`}
                        className="font-display font-bold text-base hover:text-indigo-500 transition-colors block truncate"
                      >
                        {p.name}
                      </Link>
                      <ProjectStatusBadge status={p.status} />
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {canCreate && (
                      <button
                        onClick={() => {
                          setEditingProject(p);
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-white/5"
                        title="Edit project"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => setDeleteTarget(p)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                        title="Delete project"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 line-clamp-2 min-h-[32px]">
                  {p.description || 'No project description provided.'}
                </p>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-500">Progress</span>
                    <span className="font-semibold">
                      {p.completedTasks ?? 0}/{p.totalTasks ?? 0} tasks ({p.progress ?? 0}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${p.progress ?? 0}%`, backgroundColor: p.color }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between mt-5 pt-4 border-t border-slate-100 dark:border-white/[0.06]">
                <div className="flex -space-x-2">
                  {p.members.slice(0, 4).map((m) => (
                    <Avatar key={m._id} name={m.name} color={m.avatarColor} size="xs" />
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  {p.deadline && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Calendar className="w-3 h-3" />
                      {new Date(p.deadline).toLocaleDateString()}
                    </span>
                  )}
                  <Link
                    to={`/projects/${p._id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-500 hover:underline"
                  >
                    Open <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <CreateProjectModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingProject={editingProject}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Project"
        description={`Deleting "${deleteTarget?.name}" will permanently delete all tasks and comments inside it.`}
      />
    </div>
  );
}
