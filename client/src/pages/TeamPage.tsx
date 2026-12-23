import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Trash2, Users, Copy, Crown, Clock } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { apiFetch } from '../lib/api';
import { connectSocket, getSocket } from '../lib/socket';
import { useChartTooltipStyle } from '../lib/constants';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/ui/Avatar';
import { RoleBadge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { Role, WorkspaceAnalytics } from '../types';

interface PendingInvite {
  _id: string;
  email: string;
  role: Role;
  token: string;
  expiresAt: string;
}

export function TeamPage() {
  const { user } = useAuth();
  const { activeWorkspace, refreshWorkspaces } = useWorkspace();
  const { toast } = useToast();
  const tooltipStyle = useChartTooltipStyle();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('member');
  const [submitting, setSubmitting] = useState(false);
  const [workload, setWorkload] = useState<WorkspaceAnalytics['memberWorkload']>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [loadingChart, setLoadingChart] = useState(true);
  const [transferTarget, setTransferTarget] = useState<{ id: string; name: string } | null>(null);
  const [transferring, setTransferring] = useState(false);

  const canManage = activeWorkspace?.myRole === 'owner' || activeWorkspace?.myRole === 'admin';
  const isOwner = activeWorkspace?.myRole === 'owner';

  const loadData = useCallback(async () => {
    if (!activeWorkspace) return;
    setLoadingChart(true);
    try {
      const [analyticsData, invitesData] = await Promise.all([
        apiFetch<WorkspaceAnalytics>(`/api/workspaces/${activeWorkspace._id}/analytics`),
        canManage
          ? apiFetch<{ invites: PendingInvite[] }>(`/api/workspaces/${activeWorkspace._id}/invites`)
          : Promise.resolve({ invites: [] }),
      ]);
      setWorkload(analyticsData.memberWorkload);
      setInvites(invitesData.invites);
    } catch {
      setWorkload([]);
    } finally {
      setLoadingChart(false);
    }
  }, [activeWorkspace, canManage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const socket = getSocket() || connectSocket();
    if (!socket) return;
    const refresh = () => loadData();
    socket.on('task:created', refresh);
    socket.on('task:updated', refresh);
    socket.on('task:moved', refresh);
    socket.on('task:deleted', refresh);
    socket.on('member:added', refresh);
    socket.on('member:updated', refresh);
    socket.on('member:removed', refresh);
    return () => {
      socket.off('task:created', refresh);
      socket.off('task:updated', refresh);
      socket.off('task:moved', refresh);
      socket.off('task:deleted', refresh);
      socket.off('member:added', refresh);
      socket.off('member:updated', refresh);
      socket.off('member:removed', refresh);
    };
  }, [loadData]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ pending?: boolean; invitePath?: string; message?: string }>(
        `/api/workspaces/${activeWorkspace._id}/members`,
        {
          method: 'POST',
          body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
        }
      );
      if (res.pending) {
        toast('Pending invitation created', 'info', res.message);
      } else {
        toast('Member added!', 'success', `${inviteEmail} joined ${activeWorkspace.name}.`);
      }
      setInviteEmail('');
      setInviteOpen(false);
      await refreshWorkspaces();
      loadData();
    } catch (err: any) {
      toast('Could not invite member', 'error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    if (!activeWorkspace) return;
    try {
      await apiFetch(`/api/workspaces/${activeWorkspace._id}/invites/${inviteId}`, {
        method: 'DELETE',
      });
      setInvites((prev) => prev.filter((i) => i._id !== inviteId));
      toast('Invitation revoked', 'success');
    } catch (err: any) {
      toast('Could not revoke invite', 'error', err.message);
    }
  };

  const handleRoleChange = async (memberId: string, role: Role) => {
    if (!activeWorkspace) return;
    try {
      await apiFetch(`/api/workspaces/${activeWorkspace._id}/members/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      toast('Role updated', 'success');
      await refreshWorkspaces();
    } catch (err: any) {
      toast('Role update failed', 'error', err.message);
    }
  };

  const handleRemove = async (memberId: string) => {
    if (!activeWorkspace) return;
    try {
      await apiFetch(`/api/workspaces/${activeWorkspace._id}/members/${memberId}`, {
        method: 'DELETE',
      });
      toast('Member removed', 'success');
      await refreshWorkspaces();
      loadData();
    } catch (err: any) {
      toast('Could not remove member', 'error', err.message);
    }
  };

  const handleTransferOwnership = async () => {
    if (!activeWorkspace || !transferTarget) return;
    setTransferring(true);
    try {
      await apiFetch(`/api/workspaces/${activeWorkspace._id}/transfer-ownership`, {
        method: 'POST',
        body: JSON.stringify({ newOwnerId: transferTarget.id }),
      });
      toast('Ownership transferred', 'success', `${transferTarget.name} is now workspace owner.`);
      setTransferTarget(null);
      await refreshWorkspaces();
      loadData();
    } catch (err: any) {
      toast('Transfer failed', 'error', err.message);
    } finally {
      setTransferring(false);
    }
  };

  if (!activeWorkspace) {
    return (
      <EmptyState
        icon={Users}
        title="No workspace selected"
        description="Select or create a workspace to manage team members."
      />
    );
  }

  const chartData = workload.map((w) => ({
    name: w.user.name.split(' ')[0],
    Assigned: w.assignedCount,
    Completed: w.completedCount,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl">Team Members</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage collaborators, invitations, role-based access, and workload balance in {activeWorkspace.name}.
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow"
          >
            <UserPlus className="w-4 h-4" /> Invite Member
          </button>
        )}
      </div>

      {loadingChart ? (
        <Skeleton className="h-64" />
      ) : (
        chartData.length > 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6">
            <h2 className="font-display font-bold text-base mb-1">Team Workload Distribution</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Assigned vs. completed tasks per workspace member
            </p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="Assigned" fill="#6366F1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Completed" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-white/[0.08] text-xs uppercase text-slate-400">
              <th className="py-3.5 px-5">Member</th>
              <th className="py-3.5 px-5">Title</th>
              <th className="py-3.5 px-5">Role</th>
              <th className="py-3.5 px-5">Joined</th>
              {canManage && <th className="py-3.5 px-5 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {activeWorkspace.members.map((m) => (
              <tr key={m.user._id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                <td className="py-3.5 px-5">
                  <div className="flex items-center gap-3">
                    <Avatar name={m.user.name} color={m.user.avatarColor} size="sm" />
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {m.user.name}
                        {m.user._id === user?._id && (
                          <span className="ml-2 text-[10px] text-indigo-500 font-bold">(You)</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-400">{m.user.email}</p>
                    </div>
                  </div>
                </td>
                <td className="py-3.5 px-5 text-xs text-slate-500 dark:text-slate-400">
                  {m.user.jobTitle || 'Team Member'}
                </td>
                <td className="py-3.5 px-5">
                  {canManage && m.role !== 'owner' ? (
                    <select
                      aria-label={`Role for ${m.user.name}`}
                      value={m.role}
                      onChange={(e) => handleRoleChange(m.user._id, e.target.value as Role)}
                      className="text-xs rounded-lg px-2.5 py-1 bg-slate-100 dark:bg-obsidian-850 outline-none"
                    >
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  ) : (
                    <RoleBadge role={m.role} />
                  )}
                </td>
                <td className="py-3.5 px-5 text-xs text-slate-400">
                  {new Date(m.joinedAt).toLocaleDateString()}
                </td>
                {canManage && (
                  <td className="py-3.5 px-5 text-right">
                    <div className="inline-flex items-center gap-1">
                      {isOwner && m.role !== 'owner' && (
                        <button
                          onClick={() => setTransferTarget({ id: m.user._id, name: m.user.name })}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-amber-500/10"
                          aria-label={`Transfer ownership to ${m.user.name}`}
                          title="Transfer ownership"
                        >
                          <Crown className="w-4 h-4" />
                        </button>
                      )}
                      {m.role !== 'owner' && (
                        <button
                          onClick={() => handleRemove(m.user._id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                          aria-label={`Remove ${m.user.name}`}
                          title="Remove member"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canManage && invites.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-5">
          <h2 className="font-display font-bold text-sm flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-amber-500" /> Pending Invitations ({invites.length})
          </h2>
          <div className="space-y-2">
            {invites.map((inv) => {
              const link = `${window.location.origin}/invite/${inv.token}`;
              return (
                <div
                  key={inv._id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06]"
                >
                  <div>
                    <p className="text-sm font-semibold">{inv.email}</p>
                    <p className="text-[11px] text-slate-400 capitalize">
                      Role: {inv.role} · Expires {new Date(inv.expiresAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        await navigator.clipboard.writeText(link).catch(() => undefined);
                        toast('Invite link copied', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-white/10 hover:bg-white dark:hover:bg-white/5"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Link
                    </button>
                    <button
                      onClick={() => handleRevokeInvite(inv._id)}
                      aria-label={`Revoke invite for ${inv.email}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Workspace Member"
        subtitle="Add an existing user immediately or create an invite link for new teammates"
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <label htmlFor="invite-email" className="block text-xs font-semibold mb-1.5">User Email *</label>
            <input
              id="invite-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label htmlFor="invite-role" className="block text-xs font-semibold mb-1.5">Role</label>
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Role)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-obsidian-850 outline-none"
            >
              <option value="admin">Admin — Manage members & projects</option>
              <option value="member">Member — Create & edit tasks</option>
              <option value="viewer">Viewer — Read-only access</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="px-4 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white"
            >
              {submitting ? 'Inviting...' : 'Send Invite'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        onConfirm={handleTransferOwnership}
        loading={transferring}
        title="Transfer Workspace Ownership"
        description={`Transfer ownership of "${activeWorkspace.name}" to ${transferTarget?.name}? Your role will become Admin.`}
      />
    </div>
  );
}
