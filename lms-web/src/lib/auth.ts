import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { jwtDecode } from 'jwt-decode';
import type { Role } from '../api/types';

// Формат токена, который выпускает lms-security/JwtProvider:
// { sub: email, id: number, role: "ROLE_STUDENT" | "ROLE_TEACHER" | "ROLE_ADMIN", iat, exp }
interface JwtPayload {
  sub?: string;
  id?: number;
  role?: string;
  exp?: number;
}

interface Session {
  token: string;
  userId: number;
  email: string;
  role: Role;
  expiresAt: number; // ms
}

interface AuthState {
  session: Session | null;
  signIn: (token: string) => Session;
  signOut: () => void;
}

export function parseToken(token: string): Session {
  const p = jwtDecode<JwtPayload>(token);
  const raw = (p.role ?? '').toUpperCase();
  const role: Role = raw.includes('ADMIN') ? 'ADMIN' : raw.includes('TEACHER') ? 'TEACHER' : 'STUDENT';
  if (typeof p.id !== 'number') throw new Error('В токене нет id пользователя');
  return {
    token,
    userId: p.id,
    email: p.sub ?? '',
    role,
    expiresAt: p.exp ? p.exp * 1000 : Date.now() + 24 * 3600_000,
  };
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      signIn: (token) => {
        const session = parseToken(token);
        set({ session });
        return session;
      },
      signOut: () => set({ session: null }),
    }),
    {
      name: 'kursor-auth',
      // При загрузке выкидываем протухший токен, чтобы не ловить 401 на первом же запросе
      onRehydrateStorage: () => (state) => {
        if (state?.session && state.session.expiresAt < Date.now()) state.signOut();
      },
    },
  ),
);

export const useSession = () => useAuth((s) => s.session);
