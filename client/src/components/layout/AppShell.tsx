import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Layers,
  FolderKanban,
  KanbanSquare,
  CalendarDays,
  Users,
  Bell,
  Activity,
  Settings,
  Plus,
  Search,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  ChevronDown,
  Sparkles,
  Command,
  ArrowRight,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { Avatar } from '../ui/Avatar';
import { Modal } from '../ui/Modal';
import { CreateTaskModal } from '../modals/CreateTaskModal';
import { CreateWorkspaceModal } from '../modals/CreateWorkspaceModal';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/workspaces', label: 'Workspaces', icon: Layers },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/board', label: 'Kanban Board', icon: KanbanSquare },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/team', label: 'Team Members', icon: Users },
  { to: '/notifications', label: 'Notifications', icon: Bell, badge: true },
  { to: '/activity', label: 'Activity History', icon: Activity },
  { to: '/settings', label: 'Settings', icon: Settings },
];

type SearchResults = {
  tasks: { _id: string; taskKey: string; title: string; status: string }[];
  projects: { _id: string; name: string; key: string; color: string }[];
  members: { user: { _id: string; name: string; email: string; avatarColor: string }; role: string }[];
};

export function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const {
    workspaces,
    activeWorkspace,
    projects,
    unreadCount,
    setActiveWorkspaceId,
  } = useWorkspace();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [wsModalOpen, setWsModalOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdResults, setCmdResults] = useState<SearchResults>({ tasks: [], projects: [], members: [] });
  const [cmdLoading, setCmdLoading] = useState(false);

  const wsDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setWsDropdownOpen(false);
        setMobileOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (wsDropdownRef.current && !wsDropdownRef.current.contains(e.target as Node)) {
        setWsDropdownOpen(false);
      }
    };
    document.addEventListener('keydown', onGlobalKey);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onGlobalKey);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  useEffect(() => {
    if (!cmdOpen || !activeWorkspace) return;
    if (!cmdQuery.trim()) {
      setCmdResults({ tasks: [], projects: [], members: [] });
      return;
    }
    const timer = window.setTimeout(() => {
      setCmdLoading(true);
      apiFetch<SearchResults>(
        `/api/workspaces/${activeWorkspace._id}/search?q=${encodeURIComponent(cmdQuery.trim())}`
      )
        .then((data) => setCmdResults(data))
        .catch(() => setCmdResults({ tasks: [], projects: [], members: [] }))
        .finally(() => setCmdLoading(false));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [cmdOpen, cmdQuery, activeWorkspace]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSearch.trim()) return;
    navigate(`/board?q=${encodeURIComponent(quickSearch.trim())}`);
    setMobileOpen(false);
  };

  const canCreate = activeWorkspace?.myRole !== 'viewer';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-obsidian-900 border-r border-slate-200 dark:border-white/[0.08]">
      <div className="flex items-center justify-between px-4 h-16 border-b border-slate-200 dark:border-white/[0.08]">
        <Link to="/dashboard" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-glow">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white">
              Strata
            </span>
            <span className="block text-[10px] font-medium text-slate-400 -mt-1">Work OS</span>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div ref={wsDropdownRef} className="p-3 border-b border-slate-200 dark:border-white/[0.08] relative">
        <button
          type="button"
          aria-expanded={wsDropdownOpen}
          aria-haspopup="listbox"
          onClick={() => setWsDropdownOpen((o) => !o)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.07] border border-slate-200/80 dark:border-white/[0.08] transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-6 h-6 rounded-lg shrink-0 flex items-center justify-center text-xs font-bold text-white"
              style={{ backgroundColor: activeWorkspace?.color || '#4F46E5' }}
            >
              {activeWorkspace?.name?.[0]?.toUpperCase() || 'S'}
            </span>
            <div className="text-left min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {activeWorkspace?.name || 'Select Workspace'}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 capitalize">
                {activeWorkspace?.myRole || 'member'} · {projects.length} projects
              </p>
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        {wsDropdownOpen && (
          <div
            role="listbox"
            aria-label="Switch workspace"
            className="absolute left-3 right-3 top-[64px] z-30 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-850 shadow-2xl p-1.5 space-y-1"
          >
            {workspaces.map((ws) => (
              <button
                key={ws._id}
                role="option"
                aria-selected={ws._id === activeWorkspace?._id}
                onClick={() => {
                  setActiveWorkspaceId(ws._id);
                  setWsDropdownOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs transition-colors ${
                  ws._id === activeWorkspace?._id
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <span className="truncate">{ws.name}</span>
                <span className="text-[10px] text-slate-400 capitalize ml-2">{ws.myRole}</span>
              </button>
            ))}
            <div className="pt-1 border-t border-slate-200 dark:border-white/10">
              <button
                onClick={() => {
                  setWsDropdownOpen(false);
                  setWsModalOpen(true);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
              >
                <Plus className="w-3.5 h-3.5" /> New Workspace
              </button>
            </div>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                }`
              }
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </span>
              {item.badge && unreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-indigo-600 text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}

        {projects.length > 0 && (
          <div className="pt-4 mt-4 border-t border-slate-200 dark:border-white/[0.08]">
            <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Projects
            </p>
            <div className="space-y-0.5">
              {projects.slice(0, 6).map((p) => (
                <NavLink
                  key={p._id}
                  to={`/projects/${p._id}`}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-slate-100 dark:bg-white/[0.07] text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                    }`
                  }
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">{p.key}</span>
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </nav>

      {user && (
        <div className="p-3 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2">
          <Link
            to="/settings"
            className="flex items-center gap-2.5 min-w-0 hover:opacity-85 transition-opacity"
          >
            <Avatar name={user.name} color={user.avatarColor} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.name}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{user.jobTitle || user.email}</p>
            </div>
          </Link>
          <button
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            aria-label="Sign out"
            title="Sign out"
            className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-obsidian-950 text-slate-900 dark:text-slate-100">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {mobileOpen && (
        <div role="dialog" aria-modal="true" aria-label="Navigation drawer" className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
          />
          <aside className="relative z-10 w-68 max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 px-4 lg:px-8 border-b border-slate-200 dark:border-white/[0.08] bg-white/80 dark:bg-obsidian-950/80 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <form onSubmit={handleSearchSubmit} className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Filter board tasks..."
                aria-label="Search tasks"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-white/[0.05] border border-transparent focus:border-indigo-500 focus:bg-white dark:focus:bg-obsidian-900 outline-none transition-all"
              />
            </form>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Open global command search"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <Command className="w-3 h-3" /> K
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {canCreate && projects.length > 0 && (
              <button
                onClick={() => setTaskModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New Task</span>
              </button>
            )}

            <Link
              to="/notifications"
              className="relative p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-indigo-600 text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <Modal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        title="Command Search"
        subtitle={activeWorkspace ? `Searching inside ${activeWorkspace.name}` : undefined}
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={cmdQuery}
              onChange={(e) => setCmdQuery(e.target.value)}
              placeholder="Type a task key, title, project name, or teammate..."
              aria-label="Global workspace search"
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
            />
          </div>

          {cmdLoading ? (
            <p className="text-xs text-slate-400 text-center py-6">Searching workspace...</p>
          ) : !cmdQuery.trim() ? (
            <p className="text-xs text-slate-400 text-center py-6">
              Jump directly to any task, project, or collaborator.
            </p>
          ) : (
            <div className="space-y-4 max-h-80 overflow-y-auto">
              {cmdResults.projects.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">Projects</p>
                  <div className="space-y-1">
                    {cmdResults.projects.map((p) => (
                      <button
                        key={p._id}
                        onClick={() => { setCmdOpen(false); navigate(`/projects/${p._id}`); }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-left text-xs"
                      >
                        <span className="flex items-center gap-2 font-semibold">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                          <span className="font-mono text-indigo-500">{p.key}</span>
                          <span>{p.name}</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {cmdResults.tasks.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">Tasks</p>
                  <div className="space-y-1">
                    {cmdResults.tasks.map((t) => (
                      <button
                        key={t._id}
                        onClick={() => { setCmdOpen(false); navigate(`/tasks/${t._id}`); }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-left text-xs"
                      >
                        <span className="truncate">
                          <span className="font-mono font-semibold text-indigo-500 mr-2">{t.taskKey}</span>
                          <span className="font-medium">{t.title}</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {cmdResults.members.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">Team</p>
                  <div className="space-y-1">
                    {cmdResults.members.map((m) => (
                      <button
                        key={m.user._id}
                        onClick={() => { setCmdOpen(false); navigate('/team'); }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-left text-xs"
                      >
                        <Avatar name={m.user.name} color={m.user.avatarColor} size="xs" />
                        <span className="font-semibold">{m.user.name}</span>
                        <span className="text-slate-400">{m.user.email}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {cmdResults.tasks.length === 0 &&
                cmdResults.projects.length === 0 &&
                cmdResults.members.length === 0 && (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No matching results for “{cmdQuery}”.
                  </p>
                )}
            </div>
          )}
        </div>
      </Modal>

      <CreateTaskModal open={taskModalOpen} onClose={() => setTaskModalOpen(false)} />
      <CreateWorkspaceModal open={wsModalOpen} onClose={() => setWsModalOpen(false)} />
    </div>
  );
}
