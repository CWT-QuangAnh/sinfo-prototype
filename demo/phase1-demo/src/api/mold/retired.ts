import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrapPage } from '../envelope';
import type { MoldRow } from './types';

export const moldRetiredKeys = {
  list: (page: number, size: number) => ['mold', 'retired', { page, size }] as const,
};

/** Retired/discontinued molds (archive log). Tiny volume (~84) — fetch one big page; the /mold
 *  "Đã hủy" tab filters client-side like the active list. */
export const useRetiredMolds = (page = 0, size = 500) =>
  useQuery({
    queryKey: moldRetiredKeys.list(page, size),
    queryFn: () =>
      apiClient
        .get<Envelope<MoldRow[]>>('/molds/retired', { params: { page, size } })
        .then((r) => unwrapPage<MoldRow>(r.data)),
  });
