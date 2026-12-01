import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, onUnauthorized } from "@/lib/api";

export type User = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  isGuest: boolean;
  /** The uploaded avatar; null shows an initials avatar. */
  avatarUrl: string | null;
};

type Credentials = { username: string; password: string };

type AuthContextValue = {
  /** undefined while the session is being checked; null when signed out. */
  user: User | null | undefined;
  signIn: (credentials: Credentials) => Promise<void>;
  register: (credentials: Credentials) => Promise<void>;
  /** Create a new Guest and sign in as it. */
  tryAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Re-read the signed-in User, e.g. after they edit their Profile. */
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const queryClient = useQueryClient();

  // A session starting or ending (sign in, Sign out, an expired Guest, a session the server rejected) forgets all
  // remembered content, so whoever signs in next never sees the previous User's.
  const changeSession = useCallback(
    (next: User | null) => {
      queryClient.clear();
      setUser(next);
    },
    [queryClient],
  );

  useEffect(() => {
    onUnauthorized(() => changeSession(null));
    api<{ user: User }>("/auth/me")
      .then(({ user }) => setUser(user))
      .catch((error: unknown) => {
        if (!(error instanceof ApiError && error.status === 401)) console.error(error);
        setUser(null);
      });
  }, [changeSession]);

  const signIn = useCallback(async (credentials: Credentials) => {
    const { user } = await api<{ user: User }>("/auth/login", { method: "POST", body: credentials });
    changeSession(user);
  }, [changeSession]);

  const register = useCallback(async (credentials: Credentials) => {
    const { user } = await api<{ user: User }>("/auth/register", { method: "POST", body: credentials });
    changeSession(user);
  }, [changeSession]);

  const tryAsGuest = useCallback(async () => {
    const { user } = await api<{ user: User }>("/auth/guest", { method: "POST" });
    changeSession(user);
  }, [changeSession]);

  const signOut = useCallback(async () => {
    await api("/auth/logout", { method: "POST" });
    changeSession(null);
  }, [changeSession]);

  const refreshUser = useCallback(async () => {
    const { user } = await api<{ user: User }>("/auth/me");
    setUser(user);
  }, []);

  const value = useMemo(
    () => ({ user, signIn, register, tryAsGuest, signOut, refreshUser }),
    [user, signIn, register, tryAsGuest, signOut, refreshUser],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
