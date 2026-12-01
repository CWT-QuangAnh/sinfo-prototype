import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export const IPQC_MACHINES = ['JAM', 'COIL', 'ASSY', 'TAPE', 'PIN', 'WELD', 'GRIND'] as const;
export type IpqcMachine = (typeof IPQC_MACHINES)[number];

export type IpqcCode = {
  id: number;
  code: string;
  name: string | null;
  model: string | null;
  bobin: string | null;
  machine: IpqcMachine;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string | null;
  version: number;
};

export type IpqcCodeCreate = {
  code: string;
  name?: string;
  model?: string;
  bobin?: string;
  machine: IpqcMachine;
};

export type IpqcCodeUpdate = {
  code: string;
  name?: string;
  model?: string;
  bobin?: string;
  machine: IpqcMachine;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
};

const keys = {
  all: ['master', 'ipqc-codes'] as const,
  list: (page: number, size: number, q?: string, machine?: string) =>
    [...keys.all, 'list', { page, size, q, machine }] as const,
  detail: (id: number) => [...keys.all, 'detail', id] as const,
};

export const useIpqcCodes = (page: number, size: number, q?: string, machine?: string) =>
  useQuery({
    queryKey: keys.list(page, size, q, machine),
    queryFn: () =>
      apiClient
        .get<Envelope<IpqcCode[]>>('/master/ipqc-codes', {
          params: { page, size, q, machine },
        })
        .then((r) => unwrapPage(r.data)),
  });

export const useIpqcCodeCreate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: IpqcCodeCreate) =>
      apiClient.post<Envelope<IpqcCode>>('/master/ipqc-codes', req).then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useIpqcCodeUpdate = (id: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: IpqcCodeUpdate) =>
      apiClient.put<Envelope<IpqcCode>>(`/master/ipqc-codes/${id}`, req).then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useIpqcCodeDelete = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiClient.delete<Envelope<void>>(`/master/ipqc-codes/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
};
