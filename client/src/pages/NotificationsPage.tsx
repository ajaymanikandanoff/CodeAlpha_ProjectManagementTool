import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Clock, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import type { NotificationItem } from '../types';

export function NotificationsPage() {
  const { setUnreadCount } = useWorkspace();
  const { toast } = useToast();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadOnly, setUnreadOnly] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>(
        `/api/notifications?unreadOnly=${unreadOnly}`
      );
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch (err: any) {
      toast('Could not load notifications', 'error', err.message);
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, setUnreadCount, toast]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markRead = async (id: string) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
      toast('All caught up', 'success');
    } catch (err: any) {
      toast('Failed to mark read', 'error', err.message);
    }
  };

  const removeOne = async (id: string, wasUnread: boolean) => {
    try {
      await apiFetch(`/api/notifications/${id}`, { method: 'DELETE' });
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      if (wasUnread) setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err: any) {
      toast('Could not remove notification', 'error', err.message);
    }
  };

  const clearAll = async () => {
    try {
      await apiFetch('/api/notifications', { method: 'DELETE' });
      setNotifications([]);
      setUnreadCount(0);
      toast('Notifications cleared', 'success');
    } catch (err: any) {
      toast('Could not clear notifications', 'error', err.message);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl">Notifications</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time mentions, task assignments, comments, and deadline alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setUnreadOnly((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              unreadOnly
                ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                : 'border-slate-200 dark:border-white/10'
            }`}
          >
            {unreadOnly ? 'Showing Unread' : 'Unread Only'}
          </button>
          <button
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark all read
          </button>
          {notifications.length > 0 && (
            <button
              onClick={clearAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-rose-500/30 text-rose-500 hover:bg-rose-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear all
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          description="Real-time updates and deadline reminders will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div
              key={n._id}
              className={`flex items-start justify-between gap-4 p-4 rounded-2xl border transition-colors ${
                n.read
                  ? 'border-slate-200 dark:border-white/[0.06] bg-white dark:bg-obsidian-900'
                  : 'border-indigo-500/40 bg-indigo-50/40 dark:bg-indigo-500/[0.07]'
              }`}
            >
              <div className="flex items-start gap-3">
                {n.actor ? (
                  <Avatar name={n.actor.name} color={n.actor.avatarColor} size="sm" />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold">{n.title}</p>
                    {!n.read && <span className="w-2 h-2 rounded-full bg-indigo-500" />}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to={n.link || '/dashboard'}
                  onClick={() => !n.read && markRead(n._id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-500 hover:bg-indigo-500/10"
                >
                  Open
                </Link>
                {!n.read && (
                  <button
                    onClick={() => markRead(n._id)}
                    className="px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    Mark read
                  </button>
                )}
                <button
                  onClick={() => removeOne(n._id, !n.read)}
                  aria-label="Delete notification"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
