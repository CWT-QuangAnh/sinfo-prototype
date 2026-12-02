import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMasterOptions } from './options';

export type Category = {
  id: number;
  code: string;
  nameVi: string;
  nameJa: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string | null;
  version: number;
};

export type CategoryCreate = { code: string; nameVi: string; nameJa?: string };

export type CategoryUpdate = {
  nameVi: string;
  nameJa?: string;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
};

const keys = {
  all: ['master', 'categories'] as const,
  list: (page: number, size: number, q?: string) =>
    [...keys.all, 'list', { page, size, q }] as const,
};

export const useCategories = (page: number, size: number, q?: string) =>
  useQuery({
    queryKey: keys.list(page, size, q),
    queryFn: () =>
      apiClient
        .get<Envelope<Category[]>>('/master/categories', { params: { page, size, q } })
        .then((r) => unwrapPage(r.data)),
  });

/** Lookup of active categories for FK selects. */
export const useCategoryOptions = () => useMasterOptions<Category>(keys.all, '/master/categories');

export const useCategoryCreate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CategoryCreate) =>
      apiClient
        .post<Envelope<Category>>('/master/categories', req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useCategoryUpdate = (id: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CategoryUpdate) =>
      apiClient
        .put<Envelope<Category>>(`/master/categories/${id}`, req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useCategoryDelete = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient.delete<Envelope<void>>(`/master/categories/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
