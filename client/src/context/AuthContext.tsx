import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile as updateFirebaseProfile,
} from 'firebase/auth';
import { apiFetch, getToken, setToken } from '../lib/api';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import { connectSocket, disconnectSocket } from '../lib/socket';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<User>;
  register: (payload: { name: string; email: string; password: string; jobTitle?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateUserLocal: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: User }>('/api/auth/me');
      setUser(data.user);
      connectSocket();
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    if (isFirebaseConfigured && auth) {
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        const idToken = await cred.user.getIdToken();
        const data = await apiFetch<{ token: string; user: User }>('/api/auth/google', {
          method: 'POST',
          body: JSON.stringify({ idToken }),
        });
        setToken(data.token);
        setUser(data.user);
        connectSocket();
        return;
      } catch {
        // Fall back to MongoDB password auth for seeded/legacy accounts
      }
    }
    const data = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(data.token);
    setUser(data.user);
    connectSocket();
  };

  const loginWithGoogle = async (idToken: string) => {
    const data = await apiFetch<{ token: string; user: User }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    setToken(data.token);
    setUser(data.user);
    connectSocket();
    return data.user;
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    jobTitle?: string;
  }) => {
    const data = await apiFetch<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (isFirebaseConfigured && auth) {
      try {
        const cred = await createUserWithEmailAndPassword(auth, payload.email, payload.password);
        await updateFirebaseProfile(cred.user, { displayName: payload.name });
      } catch {
        // User may already exist in Firebase Auth across shared apps
      }
    }
    setToken(data.token);
    setUser(data.user);
    connectSocket();
  };

  const logout = async () => {
    if (auth) await signOut(auth).catch(() => {});
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setToken(null);
    setUser(null);
    disconnectSocket();
  };

  const updateUserLocal = (u: User) => setUser(u);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, loginWithGoogle, register, logout, refreshUser, updateUserLocal }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
