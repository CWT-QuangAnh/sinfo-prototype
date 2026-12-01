import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';
import { unwrap } from '../envelope';
import { Envelope } from '@/types/api';

export type PermissionDef = {
  code: string;
  nameVi: string;
  nameJa: string;
  group: string;
  sortOrder: number;
};

export type RoleWithPermissions = {
  code: string;
  nameVi: string;
  nameJa: string;
  /** ADMIN: luôn full quyền, UI không cho sửa. */
  locked: boolean;
  permissions: string[];
};

export type RoleMatrix = {
  permissions: PermissionDef[];
  roles: RoleWithPermissions[];
};

export const roleKeys = {
  matrix: () => ['settings', 'roles'] as const,
};

const fetchMatrix = () =>
  apiClient.get<Envelope<RoleMatrix>>('/settings/roles').then((r) => unwrap(r.data));

const saveRolePermissions = (v: { roleCode: string; codes: string[] }) =>
  apiClient
    .put<Envelope<RoleWithPermissions>>(`/settings/roles/${v.roleCode}/permissions`, {
      codes: v.codes,
    })
    .then((r) => unwrap(r.data));

export const useRoleMatrix = () =>
  useQuery({ queryKey: roleKeys.matrix(), queryFn: fetchMatrix });

export const useUpdateRolePermissions = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveRolePermissions,
    // KHÔNG invalidate ['auth','me']: query đó enabled:false sau khi profile đã nạp nên
    // invalidate là no-op. UI của user khác đổi sau khi họ tải lại trang; backend đã chặn ngay.
    onSuccess: () => qc.invalidateQueries({ queryKey: roleKeys.matrix() }),
  });
};
