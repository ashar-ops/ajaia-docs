'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@/lib/client-types';
import { useToast } from './ToastProvider';

interface UserContextValue {
  currentUser: User | null;
  users: User[];
  loadingUsers: boolean;
  switchingUser: boolean;
  userVersion: number;
  refreshUsers: () => Promise<void>;
  switchUser: (userId: string) => Promise<User | null>;
}

const UserContext = createContext<UserContextValue | null>(null);

export function UserProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [switchingUser, setSwitchingUser] = useState(false);
  const [userVersion, setUserVersion] = useState(0);

  const refreshUsers = useCallback(async () => {
    try {
      const res = await fetch('/api/users', { cache: 'no-store' });
      if (!res.ok) {
        return;
      }
      const data = (await res.json()) as {
        currentUser: User;
        users: User[];
      };
      setCurrentUser(data.currentUser);
      setUsers(data.users);
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    void refreshUsers();
  }, [refreshUsers]);

  const switchUser = useCallback(
    async (userId: string): Promise<User | null> => {
      if (switchingUser || currentUser?.id === userId) {
        return currentUser;
      }

      setSwitchingUser(true);
      try {
        const res = await fetch('/api/auth/switch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId }),
        });

        const data = (await res.json()) as {
          currentUser?: User;
          error?: string;
        };

        if (!res.ok || !data.currentUser) {
          showToast(data.error ?? 'Failed to switch account.', 'error');
          return null;
        }

        setCurrentUser(data.currentUser);
        await refreshUsers();
        setUserVersion((prev) => prev + 1);
        showToast(`Switched to ${data.currentUser.name}`, 'info');
        return data.currentUser;
      } catch {
        showToast('Network error while switching account.', 'error');
        return null;
      } finally {
        setSwitchingUser(false);
      }
    },
    [currentUser, refreshUsers, showToast, switchingUser],
  );

  const value = useMemo(
    () => ({
      currentUser,
      users,
      loadingUsers,
      switchingUser,
      userVersion,
      refreshUsers,
      switchUser,
    }),
    [
      currentUser,
      users,
      loadingUsers,
      switchingUser,
      userVersion,
      refreshUsers,
      switchUser,
    ],
  );

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser(): UserContextValue {
  const ctx = useContext(UserContext);
  if (!ctx) {
    throw new Error('useUser must be used within a UserProvider.');
  }
  return ctx;
}
