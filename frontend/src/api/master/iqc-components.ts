import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export type IqcComponent = {
  id: number;
  name: string | null;
  code: string;
  status: 'ACTIVE' | 'INACTIVE';
  supplierIds: number[];
  createdAt: string;
  updatedAt: string | null;
  version: number;
};

export type IqcComponentCreate = {
  name?: string;
  code: string;
  supplierIds: number[];
};

export type IqcComponentUpdate = {
  name?: string;
  code: string;
  supplierIds: number[];
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
};

const keys = {
  all: ['master', 'iqc-components'] as const,
  list: (page: number, size: number, q?: string, supplierId?: number) =>
    [...keys.all, 'list', { page, size, q, supplierId }] as const,
  detail: (id: number) => [...keys.all, 'detail', id] as const,
};

export const useIqcComponents = (page: number, size: number, q?: string, supplierId?: number) =>
  useQuery({
    queryKey: keys.list(page, size, q, supplierId),
    queryFn: () =>
      apiClient
        .get<Envelope<IqcComponent[]>>('/master/iqc-components', {
          params: { page, size, q, supplierId },
        })
        .then((r) => unwrapPage(r.data)),
  });

export const useIqcComponentCreate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: IqcComponentCreate) =>
      apiClient
        .post<Envelope<IqcComponent>>('/master/iqc-components', req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useIqcComponentUpdate = (id: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: IqcComponentUpdate) =>
      apiClient
        .put<Envelope<IqcComponent>>(`/master/iqc-components/${id}`, req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useIqcComponentDelete = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient.delete<Envelope<void>>(`/master/iqc-components/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
