import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMasterOptions } from './options';

export type Supplier = {
  id: number;
  code: string;
  nameVi: string;
  nameJa: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  address: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string | null;
  version: number;
};

export type SupplierCreate = {
  code: string;
  nameVi: string;
  nameJa?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
};

export type SupplierUpdate = {
  nameVi: string;
  nameJa?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
};

const keys = {
  all: ['master', 'suppliers'] as const,
  list: (page: number, size: number, q?: string) =>
    [...keys.all, 'list', { page, size, q }] as const,
};

export const useSuppliers = (page: number, size: number, q?: string) =>
  useQuery({
    queryKey: keys.list(page, size, q),
    queryFn: () =>
      apiClient
        .get<Envelope<Supplier[]>>('/master/suppliers', { params: { page, size, q } })
        .then((r) => unwrapPage(r.data)),
  });

/** Lookup of active suppliers for FK selects (large page, code/name only needed). */
export const useSupplierOptions = () => useMasterOptions<Supplier>(keys.all, '/master/suppliers');

export const useSupplierCreate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: SupplierCreate) =>
      apiClient
        .post<Envelope<Supplier>>('/master/suppliers', req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useSupplierUpdate = (id: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: SupplierUpdate) =>
      apiClient
        .put<Envelope<Supplier>>(`/master/suppliers/${id}`, req)
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useSupplierDelete = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient.delete<Envelope<void>>(`/master/suppliers/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
