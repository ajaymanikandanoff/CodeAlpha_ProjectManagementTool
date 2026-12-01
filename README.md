# Strata — Modern SaaS Project Management & Team Collaboration Platform

**Strata** is a commercial-grade, real-time project management and team collaboration platform built for high-velocity product and engineering teams. Inspired by Linear, Asana, and Trello, it combines multi-workspace organization, role-based access control, drag-and-drop Kanban sprints, calendar scheduling, file attachments, threaded comments, live Socket.IO synchronization, and interactive Recharts analytics.

---

## Screenshots

| Landing Page | Executive Dashboard (Dark) |
|---|---|
| ![Landing Page](docs/screenshots/landing.png) | ![Dashboard Dark](docs/screenshots/dashboard-dark.png) |

| Dashboard (Light Mode) | Real-Time Kanban Board |
|---|---|
| ![Dashboard Light](docs/screenshots/dashboard-light.png) | ![Kanban Board](docs/screenshots/kanban-board.png) |

| Projects Directory | Task Details, Subtasks & Comments |
|---|---|
| ![Projects](docs/screenshots/projects.png) | ![Task Details](docs/screenshots/task-details.png) |

| Calendar & Deadlines | Mobile Responsive Dashboard |
|---|---|
| ![Calendar](docs/screenshots/calendar.png) | ![Mobile Dashboard](docs/screenshots/mobile-dashboard.png) |

---

## Core Features

### Authentication & Role-Based Security
- JWT authentication (Bearer token + HTTP-only cookie) with `bcryptjs` password hashing.
- Protected frontend routes and Express middleware authorization.
- Granular workspace RBAC roles: **`owner`**, **`admin`**, **`member`**, and **`viewer`** (enforced on workspace, project, task, attachment, and comment mutations).
- One-click Demo Account (`alex@strata.dev`) pre-populated with realistic workspaces, projects, tasks, comments, and activity history.

### Workspace & Team Management
- Create, edit, and delete multi-tenant workspaces with custom brand accents.
- Invite registered team members by email, assign/update roles, remove members, and monitor workload distribution charts.

### Project & Task Management
- Create, edit, and delete projects with unique issue keys (e.g., `STR`, `MOB`, `PDS`), statuses (`planning`, `active`, `on_hold`, `completed`), deadlines, and auto-calculated completion progress bars.
- Auto-incrementing task keys (`STR-1`, `STR-2`, ...), priorities (`low`, `medium`, `high`, `urgent`), tags, deadlines, subtasks/checklists, Multer file attachments (images, PDF, CSV, JSON, ZIP, DOCX, XLSX), and threaded comments.

### Real-Time Kanban, List, & Calendar Views
- **Kanban Board**: 4 workflow columns (`To Do`, `In Progress`, `Review`, `Completed`) with HTML5 drag-and-drop, accessible quick-move selectors, optimistic UI updates, MongoDB persistence, and live Socket.IO sync across connected workspace members.
- **List View**: Filterable tabular view with inline status switching.
- **Calendar View**: Monthly deadline calendar with overdue risk banners and click-to-schedule task creation.

### Analytics, Notifications & Activity Stream
- **Executive Dashboard**: KPI summary cards, 7-Day Task Velocity area chart, Status Distribution donut chart, upcoming deadlines list, and project progress meters.
- **Notifications & Deadline Reminders**: Automated 24-hour due-soon and overdue checks, plus real-time Socket.IO toast alerts for task assignments, status changes, comments, and workspace invites.
- **Activity History**: Workspace-wide audit log filterable by tasks, projects, comments, members, and attachments.
- **Dark & Light Mode**: Persistent theme toggle with custom Obsidian Dark and Alabaster Light design tokens.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide React, Recharts, React Router, Socket.IO Client
- **Backend**: Node.js, Express 5, Socket.IO, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, `express-validator`, Multer
- **Database**: MongoDB (with automatic `mongodb-memory-server` fallback in development when `MONGODB_URI` is not configured)
- **Testing**: Node Test Runner (`node --test`), Supertest, Playwright Core E2E verification

---

## Architecture & Folder Structure

```text
CodeAlpha_ProjectManagementTool/
├── client/                     # React + TypeScript + Vite SaaS frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── board/          # KanbanBoardView (DnD + List view + live sync)
│   │   │   ├── layout/         # AppShell (Sidebar, workspace switcher, header)
│   │   │   ├── modals/         # CreateTaskModal, CreateProjectModal, CreateWorkspaceModal
│   │   │   └── ui/             # Avatar, Badge, Modal, ConfirmDialog, Skeleton, EmptyState
│   │   ├── context/            # AuthContext, WorkspaceContext, ThemeContext, ToastContext
│   │   ├── lib/                # api.ts fetch wrapper, socket.ts client
│   │   ├── pages/              # 14 complete pages (Landing, Auth, Dashboard, Kanban, etc.)
│   │   └── types/              # Shared TypeScript domain interfaces
│   └── vite.config.ts
├── server/                     # Express 5 + Mongoose + Socket.IO backend
│   ├── src/
│   │   ├── config/             # env.js, db.js
│   │   ├── middleware/         # auth.js (JWT + RBAC), upload.js (Multer), errorHandler.js
│   │   ├── models/             # User, Workspace, Project, Task, Comment, Activity, Notification
│   │   ├── routes/             # auth, workspaces, projects, tasks, notifications
│   │   ├── utils/              # realtime.js (Socket.IO + activity/notif helpers), seed.js
│   │   ├── app.js
│   │   └── server.js
│   └── tests/                  # Automated API + RBAC integration tests
├── docs/screenshots/           # Verified application screenshots
├── .env.example
├── .gitignore
└── package.json                # NPM workspaces root
```

---

## Installation & Setup

### Prerequisites
- Node.js `>= 20`
- MongoDB (local instance or MongoDB Atlas connection string — optional in development as `MongoMemoryServer` starts automatically when `MONGODB_URI` is omitted)

### 1. Clone & Install
```bash
git clone <repository-url>
cd CodeAlpha_ProjectManagementTool
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `server/.env` and customize as needed:
```bash
cp .env.example server/.env
```

```env
PORT=5001
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/strata_pm
JWT_SECRET=replace_with_a_long_random_secret_key_at_least_32_chars
JWT_EXPIRES_IN=7d
```

> **Tip**: In development mode, if you omit `MONGODB_URI` in `server/.env`, the server automatically launches an embedded `mongodb-memory-server` and seeds the demo workspace (`alex@strata.dev` / `Password123!`).

### 3. Run Development Servers
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API & Socket.IO: `http://localhost:5001`

### 4. Run Tests & Production Build
```bash
# Run backend integration tests
npm test

# Type-check and build frontend production bundle
npm run build
```

---

## API Overview

| Domain | Endpoints |
|---|---|
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/demo`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `PATCH /api/auth/password` |
| **Workspaces** | `GET/POST /api/workspaces`, `GET/PATCH/DELETE /api/workspaces/:workspaceId`, `POST/PATCH/DELETE /api/workspaces/:workspaceId/members`, `GET /api/workspaces/:workspaceId/analytics`, `GET /api/workspaces/:workspaceId/activities` |
| **Projects** | `GET/POST /api/workspaces/:workspaceId/projects`, `GET/PATCH/DELETE /api/projects/:projectId` |
| **Tasks & Comments** | `GET/POST /api/workspaces/:workspaceId/tasks`, `GET/PATCH/DELETE /api/tasks/:taskId`, `PATCH /api/tasks/:taskId/move`, `POST/DELETE /api/tasks/:taskId/attachments`, `GET/POST /api/tasks/:taskId/comments` |
| **Notifications** | `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`, `POST /api/notifications/check-deadlines` |
