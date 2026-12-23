import React, { useCallback, useEffect, useState } from 'react';
import { Activity as ActivityIcon } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { connectSocket, getSocket } from '../lib/socket';
import { useWorkspace } from '../context/WorkspaceContext';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import type { ActivityItem } from '../types';

export function ActivityPage() {
  const { activeWorkspace, projects } = useWorkspace();
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');

  const loadActivities = useCallback(async () => {
    if (!activeWorkspace) {
      setActivities([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (typeFilter !== 'all') params.set('targetType', typeFilter);
      if (projectFilter !== 'all') params.set('projectId', projectFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await apiFetch<{ activities: ActivityItem[] }>(
        `/api/workspaces/${activeWorkspace._id}/activities${qs}`
      );
      setActivities(data.activities);
    } catch {
      setActivities([]);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, typeFilter, projectFilter]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  useEffect(() => {
    const socket = getSocket() || connectSocket();
    if (!socket || !activeWorkspace) return;
    const onNew = (item: ActivityItem) => {
      if (String(item.workspace) !== activeWorkspace._id) return;
      if (typeFilter !== 'all' && item.targetType !== typeFilter) return;
      if (projectFilter !== 'all' && String(item.project?._id || item.project) !== projectFilter) return;
      setActivities((prev) => [item, ...prev.slice(0, 59)]);
    };
    socket.on('activity:new', onNew);
    return () => {
      socket.off('activity:new', onNew);
    };
  }, [activeWorkspace, typeFilter, projectFilter]);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl">Activity History</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live workspace audit stream across projects, tasks, comments, and members.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter activity by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-900 outline-none"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.key} — {p.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter activity by event type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-900 outline-none"
          >
            <option value="all">All Events</option>
            <option value="task">Tasks</option>
            <option value="project">Projects</option>
            <option value="comment">Comments</option>
            <option value="member">Members</option>
            <option value="attachment">Attachments</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : activities.length === 0 ? (
        <EmptyState
          icon={ActivityIcon}
          title="No activity recorded yet"
          description="Workspace actions will stream here automatically."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 divide-y divide-slate-100 dark:divide-white/[0.06]">
          {activities.map((a) => (
            <div key={a._id} className="flex items-start justify-between gap-4 p-4">
              <div className="flex items-start gap-3">
                <Avatar name={a.actor.name} color={a.actor.avatarColor} size="sm" />
                <div>
                  <p className="text-sm">
                    <span className="font-semibold">{a.actor.name}</span>{' '}
                    <span className="text-slate-500 dark:text-slate-400">{a.action}</span>{' '}
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {a.targetTitle}
                    </span>
                  </p>
                  {a.details && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{a.details}</p>
                  )}
                </div>
              </div>
              <span className="text-[11px] text-slate-400 shrink-0">
                {new Date(a.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
