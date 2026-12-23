import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  FolderKanban,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  Calendar,
  TrendingUp,
  Layers,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { connectSocket, getSocket } from '../lib/socket';
import { useChartTooltipStyle } from '../lib/constants';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { DashboardSkeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { PriorityBadge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { CreateWorkspaceModal } from '../components/modals/CreateWorkspaceModal';
import type { WorkspaceAnalytics } from '../types';

export function DashboardPage() {
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const tooltipStyle = useChartTooltipStyle();
  const [analytics, setAnalytics] = useState<WorkspaceAnalytics | null>(null);
  const [days, setDays] = useState<7 | 14 | 30>(7);
  const [loading, setLoading] = useState(true);
  const [wsModalOpen, setWsModalOpen] = useState(false);

  const loadAnalytics = useCallback(async () => {
    if (!activeWorkspace) {
      setAnalytics(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<WorkspaceAnalytics>(
        `/api/workspaces/${activeWorkspace._id}/analytics?days=${days}`
      );
      setAnalytics(data);
    } catch {
      setAnalytics(null);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, days]);

  useEffect(() => {
    setLoading(true);
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    const socket = getSocket() || connectSocket();
    if (!socket) return;
    const refresh = () => loadAnalytics();
    socket.on('task:created', refresh);
    socket.on('task:updated', refresh);
    socket.on('task:moved', refresh);
    socket.on('task:deleted', refresh);
    return () => {
      socket.off('task:created', refresh);
      socket.off('task:updated', refresh);
      socket.off('task:moved', refresh);
      socket.off('task:deleted', refresh);
    };
  }, [loadAnalytics]);

  if (loading) return <DashboardSkeleton />;

  if (!activeWorkspace) {
    return (
      <>
        <EmptyState
          icon={Layers}
          title="No workspace selected"
          description="Create your first workspace to organize projects, tasks, and team members."
          action={
            <button
              onClick={() => setWsModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
            >
              Create Workspace
            </button>
          }
        />
        <CreateWorkspaceModal open={wsModalOpen} onClose={() => setWsModalOpen(false)} />
      </>
    );
  }

  const s = analytics?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            Welcome back, {user?.name.split(' ')[0]}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Overview for <span className="font-semibold text-slate-700 dark:text-slate-200">{activeWorkspace.name}</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/board"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-900 hover:bg-slate-50 dark:hover:bg-white/5"
          >
            Open Kanban Board <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Projects</span>
            <span className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500">
              <FolderKanban className="w-4 h-4" />
            </span>
          </div>
          <p className="font-display font-bold text-3xl mt-3">{s?.totalProjects ?? 0}</p>
          <p className="text-xs text-slate-400 mt-1">{s?.activeProjects ?? 0} currently active</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Completion Rate</span>
            <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <p className="font-display font-bold text-3xl mt-3">{s?.completionRate ?? 0}%</p>
          <p className="text-xs text-slate-400 mt-1">
            {s?.completedTasks ?? 0} of {s?.totalTasks ?? 0} tasks done
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">In Progress</span>
            <span className="p-2 rounded-xl bg-sky-500/10 text-sky-500">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <p className="font-display font-bold text-3xl mt-3">{s?.inProgressTasks ?? 0}</p>
          <p className="text-xs text-slate-400 mt-1">{s?.reviewTasks ?? 0} awaiting review</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Deadline Risks</span>
            <span className="p-2 rounded-xl bg-rose-500/10 text-rose-500">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <p className="font-display font-bold text-3xl mt-3">{s?.overdueCount ?? 0}</p>
          <p className="text-xs text-slate-400 mt-1">{s?.dueSoonCount ?? 0} due within 3 days</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-500" /> {days}-Day Task Velocity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tasks created vs. completed over the selected window
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-white/[0.05] p-1">
              {([7, 14, 30] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    days === d
                      ? 'bg-white dark:bg-obsidian-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.velocity || []}>
                <defs>
                  <linearGradient id="completedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="createdGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="created" stroke="#6366F1" fillOpacity={1} fill="url(#createdGrad)" strokeWidth={2} name="Created" />
                <Area type="monotone" dataKey="completed" stroke="#10B981" fillOpacity={1} fill="url(#completedGrad)" strokeWidth={2} name="Completed" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6">
          <h2 className="font-display font-bold text-base">Task Status Distribution</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Current breakdown across workflow</p>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics?.statusBreakdown || []}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={72}
                  paddingAngle={4}
                >
                  {(analytics?.statusBreakdown || []).map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            {(analytics?.statusBreakdown || []).map((item) => (
              <div key={item.key} className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-white/[0.03]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.name}
                </span>
                <span className="font-bold">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6">
          <h2 className="font-display font-bold text-base">Priority Breakdown</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Tasks segmented by urgency</p>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.priorityBreakdown || []}>
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="value" name="Tasks" radius={[6, 6, 0, 0]}>
                  {(analytics?.priorityBreakdown || []).map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-500" /> Upcoming Deadlines
            </h2>
            <Link to="/calendar" className="text-xs font-semibold text-indigo-500 hover:underline">
              Calendar View
            </Link>
          </div>

          {analytics?.upcomingDeadlines.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No pending deadlines — all caught up!</p>
          ) : (
            <div className="space-y-2.5">
              {analytics?.upcomingDeadlines.map((t) => {
                const isOverdue = t.deadline && new Date(t.deadline) < new Date();
                return (
                  <Link
                    key={t._id}
                    to={`/tasks/${t._id}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-white/[0.06] hover:border-indigo-500/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-indigo-500">{t.taskKey}</span>
                        <PriorityBadge priority={t.priority} />
                      </div>
                      <p className="text-sm font-medium truncate mt-1">{t.title}</p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {t.assignee && <Avatar name={t.assignee.name} color={t.assignee.avatarColor} size="xs" />}
                      <span
                        className={`text-xs font-medium ${
                          isOverdue ? 'text-rose-500 font-semibold' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {t.deadline ? new Date(t.deadline).toLocaleDateString() : ''}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base">Project Progress</h2>
            <Link to="/projects" className="text-xs font-semibold text-indigo-500 hover:underline">
              All Projects
            </Link>
          </div>

          {analytics?.projectStats.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No projects in this workspace yet.</p>
          ) : (
            <div className="space-y-4">
              {analytics?.projectStats.map((p) => (
                <Link key={p._id} to={`/projects/${p._id}`} className="block group">
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-semibold flex items-center gap-2 group-hover:text-indigo-500 transition-colors">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                      {p.name}
                      <span className="font-mono text-xs text-slate-400">{p.key}</span>
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {p.completed}/{p.total} ({p.progress}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${p.progress}%`, backgroundColor: p.color }}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
