
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { api, getToken, setToken } from "./api";
import type { User } from "./types";

interface AuthCtx {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    fullName: string
  ) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>(
  null as unknown as AuthCtx
);

export const useAuth = () => useContext(Ctx);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!getToken());

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  // Recharge les informations du compte connecté.
  const refreshUser = useCallback(async () => {
    const currentUser = await api.get<User>("/auth/me");
    setUser(currentUser);
  }, []);

  useEffect(() => {
    if (getToken()) {
      refreshUser()
        .catch(logout)
        .finally(() => setLoading(false));
    }

    window.addEventListener("qualitrack:logout", logout);

    return () => {
      window.removeEventListener("qualitrack:logout", logout);
    };
  }, [logout, refreshUser]);

  const authenticate = async (
    path: string,
    body: unknown
  ) => {
    const res = await api.post<{
      access_token: string;
      user: User;
    }>(path, body);

    setToken(res.access_token);
    setUser(res.user);
  };

  const value: AuthCtx = {
    user,
    loading,
    logout,
    refreshUser,

    login: (email, password) =>
      authenticate("/auth/login", { email, password }),

    register: (email, password, full_name) =>
      authenticate("/auth/register", {
        email,
        password,
        full_name,
      }),
  };

  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  );
}
