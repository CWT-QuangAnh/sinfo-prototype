import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export type Line = {
  id: number;
  code: string;
  nameVi: string;
  nameJa: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string | null;
  version: number;
};

export type LineCreate = { code: string; nameVi: string; nameJa?: string };

export type LineUpdate = {
  nameVi: string;
  nameJa?: string;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
};

const keys = {
  all: ['master', 'lines'] as const,
  list: (page: number, size: number, q?: string) =>
    [...keys.all, 'list', { page, size, q }] as const,
};

export const useLines = (page: number, size: number, q?: string) =>
  useQuery({
    queryKey: keys.list(page, size, q),
    queryFn: () =>
      apiClient
        .get<Envelope<Line[]>>('/master/lines', { params: { page, size, q } })
        .then((r) => unwrapPage(r.data)),
  });

export const useLineCreate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: LineCreate) =>
      apiClient.post<Envelope<Line>>('/master/lines', req).then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useLineUpdate = (id: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: LineUpdate) =>
      apiClient
        .put<Envelope<Line>>(`/master/lines/${id}`, req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useLineDelete = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient.delete<Envelope<void>>(`/master/lines/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
