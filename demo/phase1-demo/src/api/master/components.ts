import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMasterOptions } from './options';

export type Component = {
  id: number;
  code: string;
  nameVi: string;
  nameJa: string | null;
  drawingNo: string | null;
  supplierId: number | null;
  supplierCode: string | null;
  categoryId: number | null;
  categoryCode: string | null;
  customerId: number | null;
  customerCode: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string | null;
  version: number;
};

export type ComponentCreate = {
  code: string;
  nameVi: string;
  nameJa?: string;
  drawingNo?: string;
  supplierId?: number;
  categoryId?: number;
  customerId?: number;
};

export type ComponentUpdate = {
  nameVi: string;
  nameJa?: string;
  drawingNo?: string;
  supplierId?: number;
  categoryId?: number;
  customerId?: number;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
};

const keys = {
  all: ['master', 'components'] as const,
  list: (page: number, size: number, q?: string) =>
    [...keys.all, 'list', { page, size, q }] as const,
};

export const useComponents = (page: number, size: number, q?: string) =>
  useQuery({
    queryKey: keys.list(page, size, q),
    queryFn: () =>
      apiClient
        .get<Envelope<Component[]>>('/master/components', { params: { page, size, q } })
        .then((r) => unwrapPage(r.data)),
  });

/** Lookup of active components for FK selects (large page, code/name only needed). */
export const useComponentsOptions = () => useMasterOptions<Component>(keys.all, '/master/components');

export const useComponentCreate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ComponentCreate) =>
      apiClient
        .post<Envelope<Component>>('/master/components', req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useComponentUpdate = (id: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ComponentUpdate) =>
      apiClient
        .put<Envelope<Component>>(`/master/components/${id}`, req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useComponentDelete = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient.delete<Envelope<void>>(`/master/components/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
