import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMasterOptions } from './options';

export type Customer = {
  id: number;
  code: string;
  nameVi: string;
  nameJa: string | null;
  country: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string | null;
  version: number;
};

export type CustomerCreate = {
  code: string;
  nameVi: string;
  nameJa?: string;
  country?: string;
};

export type CustomerUpdate = {
  nameVi: string;
  nameJa?: string;
  country?: string;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
};

const keys = {
  all: ['master', 'customers'] as const,
  list: (page: number, size: number, q?: string) =>
    [...keys.all, 'list', { page, size, q }] as const,
  detail: (id: number) => [...keys.all, 'detail', id] as const,
};

export const useCustomers = (page: number, size: number, q?: string) =>
  useQuery({
    queryKey: keys.list(page, size, q),
    queryFn: () =>
      apiClient
        .get<Envelope<Customer[]>>('/master/customers', { params: { page, size, q } })
        .then((r) => unwrapPage(r.data)),
  });

/** Lookup of active customers for FK selects. */
export const useCustomerOptions = () => useMasterOptions<Customer>(keys.all, '/master/customers');

export const useCustomerCreate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CustomerCreate) =>
      apiClient
        .post<Envelope<Customer>>('/master/customers', req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useCustomerUpdate = (id: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CustomerUpdate) =>
      apiClient
        .put<Envelope<Customer>>(`/master/customers/${id}`, req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useCustomerDelete = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient.delete<Envelope<void>>(`/master/customers/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
