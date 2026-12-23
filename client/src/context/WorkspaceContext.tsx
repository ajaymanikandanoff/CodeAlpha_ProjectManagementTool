import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import { connectSocket, disconnectSocket } from '../lib/socket';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import type { NotificationItem, Project, Workspace } from '../types';

interface WorkspaceContextValue {
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  projects: Project[];
  unreadCount: number;
  loadingWorkspaces: boolean;
  setActiveWorkspaceId: (id: string) => void;
  refreshWorkspaces: () => Promise<void>;
  refreshProjects: (workspaceId?: string) => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  setUnreadCount: React.Dispatch<React.SetStateAction<number>>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string>(() => {
    return localStorage.getItem('strata_active_ws') || '';
  });
  const [projects, setProjects] = useState<Project[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);

  const activeWsRef = useRef(activeWorkspaceId);
  activeWsRef.current = activeWorkspaceId;

  const setActiveWorkspaceId = useCallback((id: string) => {
    setActiveWorkspaceIdState(id);
    if (id) localStorage.setItem('strata_active_ws', id);
    else localStorage.removeItem('strata_active_ws');
  }, []);

  const refreshWorkspaces = useCallback(async () => {
    if (!user) {
      setWorkspaces([]);
      setProjects([]);
      return;
    }
    setLoadingWorkspaces(true);
    try {
      const data = await apiFetch<{ workspaces: Workspace[] }>('/api/workspaces');
      setWorkspaces(data.workspaces);
      if (data.workspaces.length > 0) {
        const exists = data.workspaces.some((w) => w._id === activeWsRef.current);
        if (!exists) {
          setActiveWorkspaceId(data.workspaces[0]._id);
        }
      } else {
        setActiveWorkspaceId('');
      }
    } catch {
      // handled gracefully
    } finally {
      setLoadingWorkspaces(false);
    }
  }, [user, setActiveWorkspaceId]);

  const refreshProjects = useCallback(
    async (wsId?: string) => {
      const targetId = wsId || activeWsRef.current;
      if (!user || !targetId) {
        setProjects([]);
        return;
      }
      try {
        const data = await apiFetch<{ projects: Project[] }>(`/api/workspaces/${targetId}/projects`);
        setProjects(data.projects);
      } catch {
        setProjects([]);
      }
    },
    [user]
  );

  const refreshUnreadCount = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ unreadCount: number }>('/api/notifications?unreadOnly=true');
      setUnreadCount(data.unreadCount);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      refreshWorkspaces();
      refreshUnreadCount();
      apiFetch('/api/notifications/check-deadlines', { method: 'POST' })
        .then(() => refreshUnreadCount())
        .catch(() => {});
    } else {
      disconnectSocket();
      setWorkspaces([]);
      setProjects([]);
      setUnreadCount(0);
    }
  }, [user, refreshWorkspaces, refreshUnreadCount]);

  useEffect(() => {
    if (activeWorkspaceId && user) {
      refreshProjects(activeWorkspaceId);
      const socket = connectSocket();
      if (!socket) return;

      const joinCurrent = () => {
        socket.emit('workspace:join', activeWorkspaceId);
      };
      if (socket.connected) joinCurrent();
      socket.on('connect', joinCurrent);

      return () => {
        socket.off('connect', joinCurrent);
        socket.emit('workspace:leave', activeWorkspaceId);
      };
    }
  }, [activeWorkspaceId, user, refreshProjects]);

  useEffect(() => {
    if (!user) return;
    const socket = connectSocket();
    if (!socket) return;

    const onNotification = (notif: NotificationItem) => {
      setUnreadCount((c) => c + 1);
      toast(notif.title, 'info', notif.message);
    };

    const onNotifCount = (count: number) => {
      setUnreadCount(count);
    };

    const onProjectChange = () => {
      refreshProjects();
    };

    const onWorkspaceChange = () => {
      refreshWorkspaces();
    };

    socket.on('notification:new', onNotification);
    socket.on('notification:count', onNotifCount);
    socket.on('project:created', onProjectChange);
    socket.on('project:updated', onProjectChange);
    socket.on('project:deleted', onProjectChange);
    socket.on('workspace:updated', onWorkspaceChange);
    socket.on('member:added', onWorkspaceChange);
    socket.on('member:updated', onWorkspaceChange);
    socket.on('member:removed', onWorkspaceChange);

    return () => {
      socket.off('notification:new', onNotification);
      socket.off('notification:count', onNotifCount);
      socket.off('project:created', onProjectChange);
      socket.off('project:updated', onProjectChange);
      socket.off('project:deleted', onProjectChange);
      socket.off('workspace:updated', onWorkspaceChange);
      socket.off('member:added', onWorkspaceChange);
      socket.off('member:updated', onWorkspaceChange);
      socket.off('member:removed', onWorkspaceChange);
    };
  }, [user, toast, refreshProjects, refreshWorkspaces]);

  const activeWorkspace = workspaces.find((w) => w._id === activeWorkspaceId) || workspaces[0] || null;

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        activeWorkspace,
        projects,
        unreadCount,
        loadingWorkspaces,
        setActiveWorkspaceId,
        refreshWorkspaces,
        refreshProjects,
        refreshUnreadCount,
        setUnreadCount,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
