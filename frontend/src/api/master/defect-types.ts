import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export type CauseGroup = 'DESIGN' | 'PRODUCTION' | 'SUPPLIER';

export type DefectType = {
  id: number;
  code: string;
  nameVi: string;
  nameJa: string | null;
  causeGroup: CauseGroup;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string | null;
  version: number;
};

export type DefectTypeCreate = {
  code: string;
  nameVi: string;
  nameJa?: string;
  causeGroup: CauseGroup;
};

export type DefectTypeUpdate = {
  nameVi: string;
  nameJa?: string;
  causeGroup: CauseGroup;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
};

const keys = {
  all: ['master', 'defect-types'] as const,
  list: (page: number, size: number, q?: string, causeGroup?: string) =>
    [...keys.all, 'list', { page, size, q, causeGroup }] as const,
};

export const useDefectTypes = (
  page: number,
  size: number,
  q?: string,
  causeGroup?: string,
) =>
  useQuery({
    queryKey: keys.list(page, size, q, causeGroup),
    queryFn: () =>
      apiClient
        .get<Envelope<DefectType[]>>('/master/defect-types', {
          params: { page, size, q, causeGroup },
        })
        .then((r) => unwrapPage(r.data)),
  });

export const useDefectTypeCreate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: DefectTypeCreate) =>
      apiClient
        .post<Envelope<DefectType>>('/master/defect-types', req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useDefectTypeUpdate = (id: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: DefectTypeUpdate) =>
      apiClient
        .put<Envelope<DefectType>>(`/master/defect-types/${id}`, req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useDefectTypeDelete = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient
        .delete<Envelope<void>>(`/master/defect-types/${id}`)
        .then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
