import { create } from 'zustand';

export type UserProfile = {
  id: number;
  username: string;
  fullName: string;
  email: string;
  role: 'ADMIN' | 'QC_MANAGER' | 'QC_LEADER' | 'OPERATOR' | 'VIEWER';
  locale: 'vi' | 'ja';
  /** Mã quyền của vai trò, do backend trả trong /auth/login và /auth/me. */
  permissions: string[];
};

type AuthState = {
  accessToken: string | null;
  user: UserProfile | null;
  setAccessToken: (t: string) => void;
  setUser: (u: UserProfile) => void;
  clear: () => void;
  hasRole: (role: UserProfile['role']) => boolean;
  hasAnyRole: (roles: UserProfile['role'][]) => boolean;
  can: (code: string) => boolean;
};

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  user: null,
  setAccessToken: (accessToken) => set({ accessToken }),
  setUser: (user) => set({ user }),
  clear: () => set({ accessToken: null, user: null }),
  hasRole: (role) => get().user?.role === role,
  hasAnyRole: (roles) => roles.includes(get().user?.role as UserProfile['role']),
  // ADMIN luôn đúng mà không cần đọc mảng: khớp với PermissionResolver ở backend, và giữ UI
  // của admin hoạt động ngay cả khi payload permissions vì lý do nào đó rỗng.
  can: (code) => get().user?.role === 'ADMIN' || !!get().user?.permissions?.includes(code),
}));
