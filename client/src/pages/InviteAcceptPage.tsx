import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Loader2, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';

export function InviteAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const { user, loading } = useAuth();
  const { refreshWorkspaces, setActiveWorkspaceId } = useWorkspace();
  const navigate = useNavigate();

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Joining workspace...');

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setStatus('error');
      setMessage('Please sign in or register with the invited email address to accept this invitation.');
      return;
    }
    if (!token) return;

    apiFetch<{ workspaceId: string }>(`/api/workspaces/invites/${token}/accept`, {
      method: 'POST',
    })
      .then(async (data) => {
        await refreshWorkspaces();
        setActiveWorkspaceId(data.workspaceId);
        setStatus('success');
        setMessage('You have joined the workspace! Redirecting...');
        window.setTimeout(() => navigate('/dashboard'), 1200);
      })
      .catch((err: any) => {
        setStatus('error');
        setMessage(err.message || 'Invitation link is invalid or expired.');
      });
  }, [loading, user, token, refreshWorkspaces, setActiveWorkspaceId, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-obsidian-950 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-900 p-8 text-center shadow-xl">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-4">
          {status === 'loading' ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : status === 'success' ? (
            <CheckCircle2 className="w-6 h-6 text-emerald-500" />
          ) : (
            <AlertCircle className="w-6 h-6 text-rose-500" />
          )}
        </div>
        <h1 className="font-display font-bold text-xl flex items-center justify-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-500" /> Workspace Invitation
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">{message}</p>
        {status === 'error' && (
          <div className="mt-6 flex justify-center gap-3">
            {!user ? (
              <>
                <Link to="/login" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
                  Sign In
                </Link>
                <Link to="/register" className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold">
                  Register
                </Link>
              </>
            ) : (
              <Link to="/dashboard" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
                Go to Dashboard
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
