// ─── Mock API — Cài đặt, tài khoản, vai trò & quyền ──────────────────────────
//
// GET mục tiêu / hiển thị khuôn đã có ở wall.ts; ở đây chỉ thêm PUT (sửa thẳng object dùng chung
// nên Wall thấy ngay). Mọi thứ khác lưu trong bộ nhớ (data/settings.ts).

import type { RoleWithPermissions } from '@/api/settings/roles';
import type { AlertConfig, DkmtThresholds, MoldDisplay, PhThresholds, QcTarget } from '@/api/settings/types';
import type { Account, AccountRole, CreateAccount } from '@/api/users/types';
import { fail, ok, route } from '../core';
import {
  ACCOUNTS,
  PERMISSIONS,
  ROLES,
  alertConfig,
  currentSeason,
  dkmtThresholds,
  phThresholds,
} from '../data/settings';
import { DEMO_USERS } from './auth';
import { moldDisplay, targets } from './wall';

const ROLE_CODES: AccountRole[] = ['ADMIN', 'QC_MANAGER', 'QC_LEADER', 'OPERATOR', 'VIEWER'];

// ─── Mục tiêu + hiển thị khuôn ───────────────────────────────────────────────

route('PUT', '/settings/targets', ({ body }): QcTarget => Object.assign(targets, body as Partial<QcTarget>));

route('PUT', '/settings/mold-display', ({ body }): MoldDisplay =>
  Object.assign(moldDisplay, body as Partial<MoldDisplay>));

// ─── Cảnh báo mail NG ────────────────────────────────────────────────────────

route('GET', '/settings/alerts', (): AlertConfig => alertConfig);

route('PUT', '/settings/alerts', ({ body }) => {
  const b = body as AlertConfig;
  if (b.recipients.some((r) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email.trim())))
    return fail(422, 'VALIDATION_ERROR', 'Email người nhận không hợp lệ');
  // Dòng mới (id null) được cấp id tiếp theo.
  let next = Math.max(0, ...alertConfig.recipients.map((r) => r.id ?? 0), ...b.recipients.map((r) => r.id ?? 0)) + 1;
  alertConfig.ngMailEnabled = b.ngMailEnabled;
  alertConfig.recipients = b.recipients.map((r) => ({
    ...r,
    fullName: r.fullName.trim(),
    email: r.email.trim(),
    department: r.department.trim(),
    id: r.id ?? next++,
  }));
  return ok(alertConfig);
});

// ─── Ngưỡng ĐKMT ─────────────────────────────────────────────────────────────

const dkmtView = (): DkmtThresholds => ({ season: currentSeason(), areas: dkmtThresholds.areas });

route('GET', '/settings/dkmt-thresholds', dkmtView);

route('PUT', '/settings/dkmt-thresholds', ({ body }) => {
  const b = body as DkmtThresholds;
  const bad = b.areas.some((a) =>
    [a.cold, a.hot].some(
      (x) =>
        (x.tempMin != null && x.tempMax != null && x.tempMin > x.tempMax) ||
        (x.humidityMin != null && x.humidityMax != null && x.humidityMin > x.humidityMax),
    ),
  );
  if (bad) return fail(422, 'VALIDATION_ERROR', 'Giá trị Min phải nhỏ hơn hoặc bằng Max');
  // Chỉ nhận ngưỡng của khu vực đã có; tên / nhà máy / tầng giữ nguyên.
  dkmtThresholds.areas = dkmtThresholds.areas.map((a) => {
    const n = b.areas.find((x) => x.id === a.id);
    return n ? { ...a, cold: { ...n.cold }, hot: { ...n.hot } } : a;
  });
  return ok(dkmtView());
});

// ─── Ngưỡng PH ───────────────────────────────────────────────────────────────

route('GET', '/settings/ph-thresholds', (): PhThresholds => phThresholds);

route('PUT', '/settings/ph-thresholds', ({ body }) => {
  const b = body as PhThresholds;
  if (b.stpMin > b.stpMax || b.wwtpMin > b.wwtpMax) return fail(422, 'VALIDATION_ERROR', 'Giá trị Min phải nhỏ hơn hoặc bằng Max');
  return ok(Object.assign(phThresholds, b));
});

// ─── Vai trò & quyền ─────────────────────────────────────────────────────────

route('GET', '/settings/roles', () => ({ permissions: PERMISSIONS, roles: ROLES }));

route('PUT', '/settings/roles/:roleCode/permissions', ({ params, body }) => {
  const role = ROLES.find((r) => r.code === params.roleCode);
  if (!role) return fail(404, 'ROLE_NOT_FOUND', 'Không tìm thấy vai trò');
  if (role.locked) return fail(422, 'ROLE_LOCKED', 'Vai trò Quản trị viên luôn có toàn quyền');
  const known = new Set(PERMISSIONS.map((p) => p.code));
  const codes = ((body as { codes?: string[] } | null)?.codes ?? []).filter((c) => known.has(c));
  role.permissions = PERMISSIONS.map((p) => p.code).filter((c) => codes.includes(c));
  // Đồng bộ sang hồ sơ đăng nhập demo cùng vai trò (thấy được ở lần gọi /auth/me sau).
  Object.values(DEMO_USERS)
    .filter((u) => u.role === role.code)
    .forEach((u) => (u.permissions = [...role.permissions]));
  return ok(role satisfies RoleWithPermissions);
});

// ─── Tài khoản ───────────────────────────────────────────────────────────────

const findAccount = (id: string) => ACCOUNTS.find((a) => a.id === Number(id));
const notFound = () => fail(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản');
const activeAdmins = () => ACCOUNTS.filter((a) => a.role === 'ADMIN' && a.status === 'ACTIVE').length;
const lastAdminError = () => fail(422, 'USER_LAST_ADMIN', 'Phải còn ít nhất một quản trị viên đang hoạt động');

route('GET', '/users', (): Account[] => ACCOUNTS);

route('POST', '/users', ({ body }) => {
  const b = body as CreateAccount;
  const username = b.username.trim();
  const email = b.email.trim();
  if (!ROLE_CODES.includes(b.role)) return fail(422, 'VALIDATION_ERROR', 'Vai trò không hợp lệ');
  if ((b.password ?? '').length < 6) return fail(422, 'VALIDATION_ERROR', 'Mật khẩu tối thiểu 6 ký tự');
  if (ACCOUNTS.some((a) => a.username.toLowerCase() === username.toLowerCase()))
    return fail(409, 'USER_USERNAME_EXISTS', 'Tên đăng nhập đã tồn tại');
  if (ACCOUNTS.some((a) => a.email.toLowerCase() === email.toLowerCase()))
    return fail(409, 'USER_EMAIL_EXISTS', 'Email đã được dùng cho tài khoản khác');
  const acc: Account = {
    id: Math.max(0, ...ACCOUNTS.map((a) => a.id)) + 1,
    username,
    fullName: b.fullName.trim(),
    email,
    role: b.role,
    admin: b.role === 'ADMIN',
    status: 'ACTIVE',
    lastLoginAt: null,
  };
  ACCOUNTS.push(acc);
  return ok(acc);
});

route('PATCH', '/users/:id/role', ({ params, body }) => {
  const acc = findAccount(params.id);
  if (!acc) return notFound();
  const role = (body as { role?: AccountRole } | null)?.role;
  if (!role || !ROLE_CODES.includes(role)) return fail(422, 'VALIDATION_ERROR', 'Vai trò không hợp lệ');
  if (acc.role === 'ADMIN' && role !== 'ADMIN' && acc.status === 'ACTIVE' && activeAdmins() <= 1) return lastAdminError();
  acc.role = role;
  acc.admin = role === 'ADMIN';
  return ok(acc);
});

route('PATCH', '/users/:id/status', ({ params, body }) => {
  const acc = findAccount(params.id);
  if (!acc) return notFound();
  const status = (body as { status?: string } | null)?.status;
  if (status !== 'ACTIVE' && status !== 'INACTIVE') return fail(422, 'VALIDATION_ERROR', 'Trạng thái không hợp lệ');
  if (acc.role === 'ADMIN' && status === 'INACTIVE' && acc.status === 'ACTIVE' && activeAdmins() <= 1) return lastAdminError();
  acc.status = status;
  return ok(acc);
});

route('PATCH', '/users/:id/password', ({ params, body }) => {
  const acc = findAccount(params.id);
  if (!acc) return notFound();
  // Demo: không lưu mật khẩu (đăng nhập chấp nhận mật khẩu bất kỳ), chỉ kiểm tra độ dài.
  if (((body as { password?: string } | null)?.password ?? '').length < 6)
    return fail(422, 'VALIDATION_ERROR', 'Mật khẩu tối thiểu 6 ký tự');
  return ok(acc);
});

route('DELETE', '/users/:id', ({ params }) => {
  const idx = ACCOUNTS.findIndex((a) => a.id === Number(params.id));
  if (idx < 0) return notFound();
  const acc = ACCOUNTS[idx];
  if (acc.role === 'ADMIN' && acc.status === 'ACTIVE' && activeAdmins() <= 1) return lastAdminError();
  ACCOUNTS.splice(idx, 1);
  return ok(null);
});
