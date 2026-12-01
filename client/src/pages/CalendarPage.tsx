import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useWorkspace } from '../context/WorkspaceContext';
import { CreateTaskModal } from '../components/modals/CreateTaskModal';
import type { Task } from '../types';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarPage() {
  const { activeWorkspace, projects } = useWorkspace();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [createDate, setCreateDate] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const loadTasks = useCallback(async () => {
    if (!activeWorkspace) return;
    try {
      const data = await apiFetch<{ tasks: Task[] }>(
        `/api/workspaces/${activeWorkspace._id}/tasks`
      );
      setTasks(data.tasks);
    } catch {
      setTasks([]);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = useMemo(() => {
    const arr: (Date | null)[] = [];
    for (let i = 0; i < firstDay; i += 1) arr.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) arr.push(new Date(year, month, d));
    return arr;
  }, [firstDay, daysInMonth, year, month]);

  const overdueTasks = tasks.filter(
    (t) => t.deadline && t.status !== 'completed' && new Date(t.deadline) < new Date()
  );

  const canCreate = activeWorkspace?.myRole !== 'viewer' && projects.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl">Schedule & Deadlines</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Click any date to schedule a task or inspect upcoming deadlines.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-900 text-sm font-display font-bold min-w-[160px] text-center">
            {cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </span>
          <button
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {overdueTasks.length > 0 && (
        <div className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300">
          <div className="flex items-center gap-2.5 text-sm font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{overdueTasks.length}</strong> task{overdueTasks.length > 1 ? 's' : ''} past deadline.
            </span>
          </div>
          <Link to="/board" className="text-xs font-bold underline">
            Review on Board
          </Link>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 overflow-hidden">
        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-white/[0.08]">
          {DAYS.map((d) => (
            <div key={d} className="py-3 text-center text-xs font-semibold text-slate-400">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((date, idx) => {
            if (!date) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[110px] border-b border-r border-slate-100 dark:border-white/[0.05] bg-slate-50/40 dark:bg-white/[0.01]"
                />
              );
            }
            const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
              date.getDate()
            ).padStart(2, '0')}`;
            const isToday = new Date().toISOString().slice(0, 10) === iso;
            const dayTasks = tasks.filter(
              (t) => t.deadline && t.deadline.slice(0, 10) === iso
            );

            return (
              <div
                key={iso}
                className="min-h-[115px] p-2 border-b border-r border-slate-100 dark:border-white/[0.05] group hover:bg-slate-50/60 dark:hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center ${
                      isToday
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {date.getDate()}
                  </span>
                  {canCreate && (
                    <button
                      onClick={() => {
                        setCreateDate(iso);
                        setCreateOpen(true);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-indigo-500 transition-opacity"
                      title={`Schedule task on ${iso}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  {dayTasks.slice(0, 3).map((t) => (
                    <Link
                      key={t._id}
                      to={`/tasks/${t._id}`}
                      className={`block px-2 py-1 rounded-md text-[11px] font-medium truncate ${
                        t.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 line-through'
                          : t.priority === 'urgent'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      }`}
                    >
                      {t.taskKey} {t.title}
                    </Link>
                  ))}
                  {dayTasks.length > 3 && (
                    <span className="block text-[10px] text-slate-400 px-1">
                      +{dayTasks.length - 3} more
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <CreateTaskModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultDeadline={createDate}
        onCreated={() => loadTasks()}
      />
    </div>
  );
}
