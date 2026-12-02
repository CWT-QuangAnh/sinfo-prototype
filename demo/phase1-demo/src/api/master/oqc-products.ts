import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export type OqcProduct = {
  id: number;
  componentName: string | null;
  componentCode: string | null;
  customerPartCode: string | null;
  model: string | null;
  customerId: number;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string | null;
  version: number;
};

export type OqcProductCreate = {
  componentName?: string;
  componentCode?: string;
  customerPartCode?: string;
  model?: string;
  customerId: number;
};

export type OqcProductUpdate = {
  componentName?: string;
  componentCode?: string;
  customerPartCode?: string;
  model?: string;
  customerId: number;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
};

const keys = {
  all: ['master', 'oqc-products'] as const,
  list: (page: number, size: number, q?: string) =>
    [...keys.all, 'list', { page, size, q }] as const,
  detail: (id: number) => [...keys.all, 'detail', id] as const,
};

export const useOqcProducts = (page: number, size: number, q?: string) =>
  useQuery({
    queryKey: keys.list(page, size, q),
    queryFn: () =>
      apiClient
        .get<Envelope<OqcProduct[]>>('/master/oqc-products', { params: { page, size, q } })
        .then((r) => unwrapPage(r.data)),
  });

export const useOqcProductCreate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: OqcProductCreate) =>
      apiClient
        .post<Envelope<OqcProduct>>('/master/oqc-products', req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useOqcProductUpdate = (id: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: OqcProductUpdate) =>
      apiClient
        .put<Envelope<OqcProduct>>(`/master/oqc-products/${id}`, req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useOqcProductDelete = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient.delete<Envelope<void>>(`/master/oqc-products/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
