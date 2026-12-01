import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Trash2, Users } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/ui/Avatar';
import { RoleBadge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import type { Role, WorkspaceAnalytics } from '../types';

export function TeamPage() {
  const { user } = useAuth();
  const { activeWorkspace, refreshWorkspaces } = useWorkspace();
  const { toast } = useToast();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('member');
  const [submitting, setSubmitting] = useState(false);
  const [workload, setWorkload] = useState<WorkspaceAnalytics['memberWorkload']>([]);

  const canManage = activeWorkspace?.myRole === 'owner' || activeWorkspace?.myRole === 'admin';

  const loadWorkload = useCallback(async () => {
    if (!activeWorkspace) return;
    try {
      const data = await apiFetch<WorkspaceAnalytics>(
        `/api/workspaces/${activeWorkspace._id}/analytics`
      );
      setWorkload(data.memberWorkload);
    } catch {
      setWorkload([]);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    loadWorkload();
  }, [loadWorkload]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/workspaces/${activeWorkspace._id}/members`, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      toast('Member added!', 'success', `${inviteEmail} joined ${activeWorkspace.name}.`);
      setInviteEmail('');
      setInviteOpen(false);
      await refreshWorkspaces();
      loadWorkload();
    } catch (err: any) {
      toast('Could not invite member', 'error', err.message);
    } finally {
      setSubmitting(false);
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
      loadWorkload();
    } catch (err: any) {
      toast('Could not remove member', 'error', err.message);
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
            Manage collaborators, role-based access, and workload balance in {activeWorkspace.name}.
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

      {/* Workload Chart */}
      {chartData.length > 0 && (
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
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#141925',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '12px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Assigned" fill="#6366F1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Completed" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Members Table */}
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
                    {m.role !== 'owner' && (
                      <button
                        onClick={() => handleRemove(m.user._id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                        title="Remove member"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Workspace Member"
        subtitle="Add any registered Strata user by their email address"
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">User Email *</label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Role</label>
            <select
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
    </div>
  );
}
