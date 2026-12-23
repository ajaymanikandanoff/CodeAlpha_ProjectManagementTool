import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Edit3, Trash2, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { connectSocket, getSocket } from '../lib/socket';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { ProjectStatusBadge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { Skeleton } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { CreateProjectModal } from '../components/modals/CreateProjectModal';
import { KanbanBoardView } from '../components/board/KanbanBoardView';
import type { Project, Role } from '../types';

export function ProjectDetailsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { refreshProjects } = useWorkspace();
  const { toast } = useToast();

  const [project, setProject] = useState<Project | null>(null);
  const [myRole, setMyRole] = useState<Role>('member');
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadProject = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const data = await apiFetch<{ project: Project; myRole: Role }>(`/api/projects/${projectId}`);
      setProject(data.project);
      setMyRole(data.myRole);
    } catch (err: any) {
      toast('Project unavailable', 'error', err.message);
      navigate('/projects');
    } finally {
      setLoading(false);
    }
  }, [projectId, navigate, toast]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  useEffect(() => {
    const socket = getSocket() || connectSocket();
    if (!socket || !projectId) return;
    const onUpdated = (updated: Project) => {
      if (updated._id === projectId) setProject(updated);
    };
    const onDeleted = ({ projectId: deletedId }: { projectId: string }) => {
      if (deletedId === projectId) {
        toast('Project was deleted', 'info');
        navigate('/projects');
      }
    };
    socket.on('project:updated', onUpdated);
    socket.on('project:deleted', onDeleted);
    return () => {
      socket.off('project:updated', onUpdated);
      socket.off('project:deleted', onDeleted);
    };
  }, [projectId, navigate, toast]);

  const handleDelete = async () => {
    if (!project) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/projects/${project._id}`, { method: 'DELETE' });
      toast('Project deleted', 'success');
      await refreshProjects();
      navigate('/projects');
    } catch (err: any) {
      toast('Delete failed', 'error', err.message);
    } finally {
      setDeleting(false);
    }
  };

  if (loading || !project) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-36" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/projects"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-500"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Projects
      </Link>

      <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span
              style={{ backgroundColor: project.color }}
              className="w-12 h-12 rounded-2xl text-white font-mono font-bold flex items-center justify-center shrink-0"
            >
              {project.key}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display font-bold text-2xl">{project.name}</h1>
                <ProjectStatusBadge status={project.status} />
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-2xl">
                {project.description || 'No project description provided.'}
              </p>
              <div className="flex flex-wrap items-center gap-5 mt-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Deadline: {project.deadline ? new Date(project.deadline).toLocaleDateString() : 'Not set'}
                </span>
                <span className="inline-flex items-center gap-2">
                  <Users className="w-3.5 h-3.5" />
                  <span className="flex -space-x-1.5">
                    {project.members.map((m) => (
                      <Avatar key={m._id} name={m.name} color={m.avatarColor} size="xs" />
                    ))}
                  </span>
                </span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Progress: {project.progress ?? 0}% ({project.completedTasks ?? 0}/{project.totalTasks ?? 0})
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {myRole !== 'viewer' && (
              <button
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
            )}
            {(myRole === 'owner' || myRole === 'admin') && (
              <button
                onClick={() => setDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-rose-500/30 text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            )}
          </div>
        </div>
      </div>

      <KanbanBoardView fixedProjectId={project._id} />

      <CreateProjectModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingProject={project}
        onSaved={(updated) => setProject(updated)}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Project"
        description={`Are you sure you want to delete "${project.name}" and all its tasks?`}
      />
    </div>
  );
}
