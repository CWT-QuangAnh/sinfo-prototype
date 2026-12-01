import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Account, AccountRole, CreateAccount } from './types';

export const usersKeys = {
  all: ['users'] as const,
  list: () => [...usersKeys.all, 'list'] as const,
};

export const useAccounts = () =>
  useQuery({
    queryKey: usersKeys.list(),
    queryFn: () => apiClient.get<Envelope<Account[]>>('/users').then((r) => unwrap(r.data)),
  });

export const useCreateAccount = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateAccount) =>
      apiClient.post<Envelope<Account>>('/users', req).then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: usersKeys.all }),
  });
};

export const useUpdateRole = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: number; role: AccountRole }) =>
      apiClient.patch<Envelope<Account>>(`/users/${id}/role`, { role }).then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: usersKeys.all }),
  });
};

export const useUpdateStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'ACTIVE' | 'INACTIVE' }) =>
      apiClient.patch<Envelope<Account>>(`/users/${id}/status`, { status }).then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: usersKeys.all }),
  });
};

export const useResetPassword = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, password }: { id: number; password: string }) =>
      apiClient
        .patch<Envelope<Account>>(`/users/${id}/password`, { password })
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: usersKeys.all }),
  });
};

export const useDeleteAccount = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient.delete<Envelope<void>>(`/users/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: usersKeys.all }),
  });
};
