import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export type Employee = {
  id: number;
  code: string;
  fullName: string;
  position: string | null;
  department: string | null;
  userId: number | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string | null;
  version: number;
};

export type EmployeeCreate = {
  code: string;
  fullName: string;
  position?: string;
  department?: string;
};

export type EmployeeUpdate = {
  fullName: string;
  position?: string;
  department?: string;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
};

const keys = {
  all: ['master', 'employees'] as const,
  list: (page: number, size: number, q?: string) =>
    [...keys.all, 'list', { page, size, q }] as const,
};

export const useEmployees = (page: number, size: number, q?: string) =>
  useQuery({
    queryKey: keys.list(page, size, q),
    queryFn: () =>
      apiClient
        .get<Envelope<Employee[]>>('/master/employees', { params: { page, size, q } })
        .then((r) => unwrapPage(r.data)),
  });

export const useEmployeeCreate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: EmployeeCreate) =>
      apiClient
        .post<Envelope<Employee>>('/master/employees', req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useEmployeeUpdate = (id: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: EmployeeUpdate) =>
      apiClient
        .put<Envelope<Employee>>(`/master/employees/${id}`, req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useEmployeeDelete = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient.delete<Envelope<void>>(`/master/employees/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
