// ─── Mock API — đăng nhập ────────────────────────────────────────────────────
//
// Demo: nhập tên đăng nhập bất kỳ trong DEMO_USERS, mật khẩu bất kỳ (không kiểm tra).
// "Phiên" lưu ở sessionStorage để tải lại trang vẫn còn đăng nhập (thay cookie refresh của bản thật).

import type { UserProfile } from '@/store/auth';
import { fail, ok, route } from '../core';

/** Mã quyền mà UI Phase 1 kiểm tra qua `can(...)`. */
const ALL_PERMISSIONS = [
  'note.edit',
  'doisach.upload',
  'doisach.download',
  'doisach.delete',
  'settings.alerts.edit',
  'settings.dkmt.edit',
  'settings.mold.edit',
  'settings.ph.edit',
  'settings.targets.edit',
  'settings.account.manage',
  'settings.master.edit',
];

export const DEMO_USERS: Record<string, UserProfile> = {
  admin: { id: 1, username: 'admin', fullName: 'Quản trị hệ thống', email: 'admin@demo.local', role: 'ADMIN', locale: 'vi', permissions: ALL_PERMISSIONS },
  qc: { id: 2, username: 'qc', fullName: 'Trần Thị Hạnh', email: 'qc@demo.local', role: 'QC_MANAGER', locale: 'vi', permissions: ALL_PERMISSIONS },
  operator: { id: 3, username: 'operator', fullName: 'Lê Thu Hà', email: 'operator@demo.local', role: 'OPERATOR', locale: 'vi', permissions: ['note.edit', 'doisach.upload', 'doisach.download'] },
  leader: { id: 9, username: 'leader', fullName: 'Lê Văn Minh', email: 'leader@demo.local', role: 'QC_LEADER', locale: 'vi', permissions: ['note.edit', 'doisach.upload', 'doisach.download', 'doisach.delete'] },
  viewer: { id: 4, username: 'viewer', fullName: 'Khách xem', email: 'viewer@demo.local', role: 'VIEWER', locale: 'vi', permissions: ['doisach.download'] },
};

const SESSION_KEY = 'p1demo.session';

function currentUser(): UserProfile | null {
  try {
    const name = sessionStorage.getItem(SESSION_KEY);
    return name ? (DEMO_USERS[name] ?? null) : null;
  } catch {
    return null;
  }
}

const token = (u: UserProfile) => `mock-token-${u.username}`;

route('POST', '/auth/login', ({ body }) => {
  const { username } = (body ?? {}) as { username?: string };
  // Nhận tên hoặc email (form đăng nhập bắt tối thiểu 3 ký tự, nên Manager "qc" đăng nhập bằng qc@demo.local).
  const name = (username ?? '').trim().toLowerCase();
  const user = DEMO_USERS[name] ?? Object.values(DEMO_USERS).find((u) => u.email.toLowerCase() === name);
  if (!user) return fail(401, 'AUTH_INVALID_CREDENTIALS', 'Tài khoản demo: admin, qc@demo.local, leader, operator, viewer (mật khẩu bất kỳ)');
  try {
    sessionStorage.setItem(SESSION_KEY, user.username);
  } catch {
    // Không có sessionStorage → tải lại trang sẽ phải đăng nhập lại; vẫn dùng được.
  }
  return ok({ accessToken: token(user), accessTokenExpiresIn: 3600, user });
});

route('POST', '/auth/refresh', () => {
  const user = currentUser();
  return user ? ok({ accessToken: token(user) }) : fail(401, 'AUTH_REFRESH_INVALID', 'Chưa đăng nhập');
});

route('GET', '/auth/me', () => {
  const user = currentUser();
  return user ? ok(user) : fail(401, 'AUTH_UNAUTHORIZED', 'Chưa đăng nhập');
});

route('POST', '/auth/logout', () => {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // bỏ qua
  }
  return ok(null);
});

route('POST', '/auth/change-password', () => ok(null));
