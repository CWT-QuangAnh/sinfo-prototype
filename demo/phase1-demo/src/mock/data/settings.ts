// ─── Mock dữ liệu — Cài đặt (cảnh báo, ngưỡng ĐKMT/PH, vai trò, tài khoản) ─────
//
// Tất cả lưu trong bộ nhớ: sửa ở màn Cài đặt thấy ngay, tải lại trang thì về mặc định.

import type { PermissionDef, RoleWithPermissions } from '@/api/settings/roles';
import type { AlertConfig, DkmtBounds, DkmtThresholds, PhThresholds } from '@/api/settings/types';
import type { Account } from '@/api/users/types';
import { DEMO_USERS } from '../handlers/auth';
import { today } from './seed';

// ─── Cảnh báo NG qua mail ────────────────────────────────────────────────────

export const alertConfig: AlertConfig = {
  ngMailEnabled: true,
  recipients: [
    { id: 1, fullName: 'Nguyễn Văn Minh', email: 'minh.nv@sinfonia-demo.local', department: 'QC', receiveNgMail: true },
    { id: 2, fullName: 'Trần Thị Hạnh', email: 'hanh.tt@sinfonia-demo.local', department: 'QC', receiveNgMail: true },
    { id: 3, fullName: 'Phạm Quốc Huy', email: 'huy.pq@sinfonia-demo.local', department: 'PUR', receiveNgMail: true },
    { id: 4, fullName: 'Lê Thu Hà', email: 'ha.lt@sinfonia-demo.local', department: 'PC', receiveNgMail: false },
    { id: 5, fullName: 'Đỗ Mạnh Cường', email: 'cuong.dm@sinfonia-demo.local', department: 'PRO', receiveNgMail: true },
    { id: 6, fullName: 'Vũ Ngọc Anh', email: 'anh.vn@sinfonia-demo.local', department: 'PRO', receiveNgMail: false },
  ],
};

// ─── Ngưỡng ĐKMT — cùng 8 khu vực với ô ĐKMT trên Wall ───────────────────────

const COLD: DkmtBounds = { tempMin: 18, tempMax: 28, humidityMin: 40, humidityMax: 65 };
const HOT: DkmtBounds = { tempMin: 22, tempMax: 30, humidityMin: 45, humidityMax: 70 };

const AREAS: [name: string, factory: string, floor: string][] = [
  ['Mài', 'NM1', 'T1'],
  ['JAM', 'NM1', 'T1'],
  ['Quấn dây', 'NM1', 'T2'],
  ['Lắp ráp', 'NM1', 'T2'],
  ['Cầu nối 1', 'Cầu nối', 'T2'],
  ['Cầu nối 2', 'Cầu nối', 'T2'],
  ['Kiểm tra', 'NM2', 'T2'],
  ['Đóng gói', 'NM2', 'T2'],
];

export const dkmtThresholds: Omit<DkmtThresholds, 'season'> = {
  areas: AREAS.map(([name, factory, floor], i) => ({ id: i + 1, name, factory, floor, cold: { ...COLD }, hot: { ...HOT } })),
};

/** Mùa theo luật của Wall: tháng 11 → 3 là COLD, còn lại HOT. */
export const currentSeason = (): DkmtThresholds['season'] => {
  const m = today().month() + 1;
  return m >= 11 || m <= 3 ? 'COLD' : 'HOT';
};

// ─── Ngưỡng PH — khớp nhãn "5-9" (STP) và "6-8.5" (WWTP) trên Wall ───────────

export const phThresholds: PhThresholds = { stpMin: 5, stpMax: 9, wwtpMin: 6, wwtpMax: 8.5 };

// ─── Vai trò & quyền ─────────────────────────────────────────────────────────

const perm = (code: string, nameVi: string, nameJa: string, group: string, sortOrder: number): PermissionDef => ({
  code, nameVi, nameJa, group, sortOrder,
});

/** Nhóm theo i18n `settings.roles.group.*` (note / doisach / settings), đã sắp theo sortOrder. */
export const PERMISSIONS: PermissionDef[] = [
  perm('note.edit', 'Sửa ghi chú', 'メモ編集', 'note', 10),
  perm('doisach.upload', 'Tải lên đối sách', '対策書アップロード', 'doisach', 20),
  perm('doisach.download', 'Tải xuống đối sách', '対策書ダウンロード', 'doisach', 21),
  perm('doisach.delete', 'Xoá đối sách', '対策書削除', 'doisach', 22),
  perm('settings.targets.edit', 'Sửa mục tiêu QC', 'QC目標編集', 'settings', 30),
  perm('settings.alerts.edit', 'Sửa cảnh báo mail NG', 'NGメール設定編集', 'settings', 31),
  perm('settings.dkmt.edit', 'Sửa ngưỡng ĐKMT', '環境条件しきい値編集', 'settings', 32),
  perm('settings.ph.edit', 'Sửa ngưỡng PH', 'PHしきい値編集', 'settings', 33),
  perm('settings.mold.edit', 'Sửa hiển thị khuôn', '金型表示設定編集', 'settings', 34),
  perm('settings.master.edit', 'Sửa dữ liệu hệ thống', 'マスタデータ編集', 'settings', 35),
  perm('settings.account.manage', 'Quản lý tài khoản & phân quyền', 'アカウント・権限管理', 'settings', 36),
];

const ROLE_NAMES: [code: RoleWithPermissions['code'], nameVi: string, nameJa: string][] = [
  ['ADMIN', 'Quản trị viên', '管理者'],
  ['QC_MANAGER', 'Quản lý QC', 'QC管理者'],
  ['QC_LEADER', 'Trưởng nhóm QC', 'QCリーダー'],
  ['OPERATOR', 'Nhân viên', '作業者'],
  ['VIEWER', 'Người xem', '閲覧者'],
];

/** Quyền ban đầu lấy từ tài khoản demo cùng vai trò (auth.ts); ADMIN luôn đủ quyền. */
const initialPerms = (role: string) =>
  role === 'ADMIN'
    ? PERMISSIONS.map((p) => p.code)
    : [...(Object.values(DEMO_USERS).find((u) => u.role === role)?.permissions ?? [])];

export const ROLES: RoleWithPermissions[] = ROLE_NAMES.map(([code, nameVi, nameJa]) => ({
  code, nameVi, nameJa, locked: code === 'ADMIN', permissions: initialPerms(code),
}));

// ─── Tài khoản ───────────────────────────────────────────────────────────────

const ago = (days: number, hour: number) => today().subtract(days, 'day').hour(hour).toISOString();

export const ACCOUNTS: Account[] = [
  ...Object.values(DEMO_USERS).map((u, i): Account => ({
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    admin: u.role === 'ADMIN',
    status: 'ACTIVE',
    lastLoginAt: ago(i, 8 + i),
  })),
  { id: 5, username: 'minh.nv', fullName: 'Nguyễn Văn Minh', email: 'minh.nv@sinfonia-demo.local', role: 'QC_MANAGER', admin: false, status: 'ACTIVE', lastLoginAt: ago(1, 9) },
  { id: 6, username: 'huy.pq', fullName: 'Phạm Quốc Huy', email: 'huy.pq@sinfonia-demo.local', role: 'OPERATOR', admin: false, status: 'ACTIVE', lastLoginAt: ago(3, 14) },
  { id: 7, username: 'cuong.dm', fullName: 'Đỗ Mạnh Cường', email: 'cuong.dm@sinfonia-demo.local', role: 'OPERATOR', admin: false, status: 'INACTIVE', lastLoginAt: ago(40, 10) },
  { id: 8, username: 'anh.vn', fullName: 'Vũ Ngọc Anh', email: 'anh.vn@sinfonia-demo.local', role: 'VIEWER', admin: false, status: 'ACTIVE', lastLoginAt: null },
];
