import React, { useState } from 'react';
import { Sun, Moon, Save, Shield, Bell } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { ACCENT_COLORS } from '../lib/constants';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/ui/Avatar';
import type { User } from '../types';

export function SettingsPage() {
  const { user, updateUserLocal } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#4F46E5');
  const [prefs, setPrefs] = useState({
    taskAssigned: user?.notificationPrefs?.taskAssigned ?? true,
    comments: user?.notificationPrefs?.comments ?? true,
    deadlines: user?.notificationPrefs?.deadlines ?? true,
    statusChanges: user?.notificationPrefs?.statusChanges ?? true,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const data = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, jobTitle, bio, avatarColor, notificationPrefs: prefs }),
      });
      updateUserLocal(data.user);
      toast('Profile & preferences saved', 'success');
    } catch (err: any) {
      toast('Update failed', 'error', err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await apiFetch('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      toast('Password updated', 'success');
    } catch (err: any) {
      toast('Password update failed', 'error', err.message);
    } finally {
      setSavingPassword(false);
    }
  };

  const togglePref = async (key: keyof typeof prefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      const data = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ notificationPrefs: next }),
      });
      updateUserLocal(data.user);
      toast('Notification preference updated', 'success');
    } catch (err: any) {
      setPrefs(prefs);
      toast('Failed to save preference', 'error', err.message);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display font-bold text-2xl">Account & Workspace Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Customize your profile identity, notification rules, appearance theme, and security credentials.
        </p>
      </div>

      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6 space-y-5"
      >
        <div className="flex items-center gap-4">
          <Avatar name={name || user?.name || 'U'} color={avatarColor} size="lg" />
          <div>
            <h2 className="font-display font-bold text-base">Profile Information</h2>
            <p className="text-xs text-slate-400">{user?.email}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="settings-name" className="block text-xs font-semibold mb-1.5">Full Name</label>
            <input
              id="settings-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label htmlFor="settings-title" className="block text-xs font-semibold mb-1.5">Job Title</label>
            <input
              id="settings-title"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="settings-bio" className="block text-xs font-semibold mb-1.5">Bio</label>
          <textarea
            id="settings-bio"
            rows={2}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <p className="block text-xs font-semibold mb-2">Avatar Accent Color</p>
          <div className="flex items-center gap-2.5">
            {ACCENT_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                aria-label={`Select ${c.label} accent`}
                aria-pressed={avatarColor === c.hex}
                onClick={() => setAvatarColor(c.hex)}
                style={{ backgroundColor: c.hex }}
                className={`w-7 h-7 rounded-full transition-transform ${
                  avatarColor === c.hex ? 'ring-2 ring-offset-2 ring-indigo-500 scale-110 dark:ring-offset-obsidian-900' : ''
                }`}
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-glow disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" /> {savingProfile ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6 space-y-4">
        <h2 className="font-display font-bold text-base flex items-center gap-2">
          <Bell className="w-4 h-4 text-indigo-500" /> Notification Preferences
        </h2>
        <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
          {[
            { key: 'taskAssigned' as const, label: 'Task assignments', desc: 'Notify me when a teammate assigns a task to me.' },
            { key: 'comments' as const, label: 'Comments & mentions', desc: 'Notify me when someone comments on my tasks.' },
            { key: 'deadlines' as const, label: 'Deadline reminders', desc: 'Alert me when assigned tasks are due within 24h or overdue.' },
            { key: 'statusChanges' as const, label: 'Status transitions', desc: 'Notify me when my assigned tasks move across board columns.' },
          ].map((item) => (
            <label key={item.key} className="flex items-center justify-between gap-4 py-3 cursor-pointer">
              <div>
                <span className="block text-sm font-semibold">{item.label}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{item.desc}</span>
              </div>
              <input
                type="checkbox"
                checked={prefs[item.key]}
                onChange={() => togglePref(item.key)}
                className="w-4 h-4 rounded text-indigo-600"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6">
        <h2 className="font-display font-bold text-base mb-1">Appearance</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Choose between Strata Obsidian Dark or Crisp Titanium Light mode.
        </p>
        <div className="grid grid-cols-2 gap-3 max-w-sm">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-semibold ${
              theme === 'light'
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 dark:border-white/10'
            }`}
          >
            <Sun className="w-4 h-4" /> Light Mode
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-semibold ${
              theme === 'dark'
                ? 'border-indigo-500 bg-indigo-500/15 text-indigo-300'
                : 'border-slate-200 dark:border-white/10'
            }`}
          >
            <Moon className="w-4 h-4" /> Dark Mode
          </button>
        </div>
      </div>

      <form
        onSubmit={handlePasswordChange}
        className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6 space-y-4"
      >
        <h2 className="font-display font-bold text-base flex items-center gap-2">
          <Shield className="w-4 h-4 text-indigo-500" /> Update Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="curr-pass" className="block text-xs font-semibold mb-1.5">Current Password</label>
            <input
              id="curr-pass"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-pass" className="block text-xs font-semibold mb-1.5">New Password (min 6 chars)</label>
            <input
              id="new-pass"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingPassword}
          className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white/10 text-white text-xs font-semibold"
        >
          {savingPassword ? 'Updating...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
}
