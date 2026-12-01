import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Sparkles,
  ArrowRight,
  KanbanSquare,
  BarChart3,
  Zap,
  ShieldCheck,
  CalendarDays,
  Users,
  CheckCircle2,
  Sun,
  Moon,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: KanbanSquare,
    title: 'Real-Time Kanban & List Views',
    desc: 'Drag tasks across To Do, In Progress, Review, and Completed with instant MongoDB persistence and Socket.IO sync.',
  },
  {
    icon: BarChart3,
    title: 'Executive Analytics & Velocity',
    desc: 'Track sprint throughput, overdue risks, member workload, and completion velocity in clean interactive charts.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-Based Workspace Security',
    desc: 'Granular Owner, Admin, Member, and Viewer permissions enforced across every project, task, and comment.',
  },
  {
    icon: CalendarDays,
    title: 'Deadline Calendar & Reminders',
    desc: 'Visualize project milestones on a monthly schedule with automated 24-hour and overdue alerts.',
  },
  {
    icon: Users,
    title: 'Multi-Workspace Collaboration',
    desc: 'Switch effortlessly between engineering, design, and launch workspaces with live activity audit logs.',
  },
  {
    icon: Zap,
    title: 'Instant Notifications & Files',
    desc: 'Upload task attachments, collaborate in threaded comments, and receive real-time mentions.',
  },
];

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-obsidian-950 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-obsidian-950/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-glow">
              <Sparkles className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-lg tracking-tight">Strata</span>
          </Link>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow"
              >
                Open Workspace <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-white"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow"
                >
                  Get Started <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-16 pb-24 px-4 sm:px-6">
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full bg-indigo-500/20 blur-[130px]" />
        </div>

        <div className="max-w-5xl mx-auto text-center relative z-10">
          <motion.div
            initial={{ opacity: 0.9, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-semibold mb-6"
          >
            <Sparkles className="w-3.5 h-3.5" /> Built for modern high-velocity product teams
          </motion.div>

          <motion.h1
            initial={{ opacity: 0.9, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28 }}
            className="font-display font-extrabold text-4xl sm:text-6xl tracking-tight leading-[1.08]"
          >
            Ship projects with{' '}
            <span className="bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-400 bg-clip-text text-transparent">
              architectural clarity
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0.9, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed"
          >
            Strata unifies workspaces, Kanban sprints, deadline calendars, live team chat comments,
            and real-time analytics into one serene command center.
          </motion.p>

          <motion.div
            initial={{ opacity: 0.9, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3.5"
          >
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow transition-all"
            >
              Start Free Workspace <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl text-sm font-semibold border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/[0.08] transition-all"
            >
              Try Interactive Demo
            </Link>
          </motion.div>

          {/* Interactive Preview Mockup */}
          <motion.div
            initial={{ opacity: 0.9, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="mt-14 rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-900 p-4 sm:p-6 shadow-2xl text-left"
          >
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200 dark:border-white/[0.08]">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-rose-500/80" />
                <span className="w-3 h-3 rounded-full bg-amber-500/80" />
                <span className="w-3 h-3 rounded-full bg-emerald-500/80" />
                <span className="ml-3 text-xs font-mono text-slate-400">
                  strata.app / strata-product-studio / board
                </span>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-500">
                ● Live Socket.IO Sync
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                { name: 'To Do', dot: 'bg-slate-400', key: 'STR-4', title: 'S3 storage adapter & file validation', tag: 'Medium' },
                { name: 'In Progress', dot: 'bg-indigo-500', key: 'STR-2', title: 'Real-time Kanban drag-and-drop sync', tag: 'High' },
                { name: 'Review', dot: 'bg-amber-500', key: 'STR-3', title: 'Executive velocity analytics dashboard', tag: 'High' },
                { name: 'Completed', dot: 'bg-emerald-500', key: 'STR-1', title: 'JWT session & RBAC workspace guards', tag: 'Shipped' },
              ].map((card) => (
                <div
                  key={card.key}
                  className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-obsidian-850 p-3.5"
                >
                  <div className="flex items-center gap-2 mb-3">
                    <span className={`w-2 h-2 rounded-full ${card.dot}`} />
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{card.name}</span>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-obsidian-900 p-3">
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="font-mono font-semibold text-indigo-500">{card.key}</span>
                      <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-500 font-medium">
                        {card.tag}
                      </span>
                    </div>
                    <p className="text-xs font-semibold leading-snug">{card.title}</p>
                    <div className="flex items-center gap-1.5 mt-3 text-[11px] text-emerald-500">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Synced to MongoDB
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="py-20 px-4 sm:px-6 border-t border-slate-200/80 dark:border-white/[0.06]">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="font-display font-bold text-3xl">Everything teams need to execute</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
              Designed with zero bloat — every workflow persisted in real time.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 p-6 hover:border-indigo-500/40 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-bold text-base">{f.title}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="py-8 px-4 border-t border-slate-200/80 dark:border-white/[0.06] text-center text-xs text-slate-500 dark:text-slate-400">
        Strata Work OS · Built for CodeAlpha Full Stack Development Internship
      </footer>
    </div>
  );
}
