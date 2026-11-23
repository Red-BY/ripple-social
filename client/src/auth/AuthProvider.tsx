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

  useEffect(() => {
    onUnauthorized(() => setUser(null));
    api<{ user: User }>("/auth/me")
      .then(({ user }) => setUser(user))
      .catch((error: unknown) => {
        if (!(error instanceof ApiError && error.status === 401)) console.error(error);
        setUser(null);
      });
  }, []);

  const signIn = useCallback(async (credentials: Credentials) => {
    const { user } = await api<{ user: User }>("/auth/login", { method: "POST", body: credentials });
    setUser(user);
  }, []);

  const register = useCallback(async (credentials: Credentials) => {
    const { user } = await api<{ user: User }>("/auth/register", { method: "POST", body: credentials });
    setUser(user);
  }, []);

  const tryAsGuest = useCallback(async () => {
    const { user } = await api<{ user: User }>("/auth/guest", { method: "POST" });
    setUser(user);
  }, []);

  const signOut = useCallback(async () => {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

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
