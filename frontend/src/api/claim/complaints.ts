import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrapPage } from '../envelope';
import { claimKeys } from './summary';
import type { ComplaintRow } from './types';

/** Volume is tiny (<5k ever, 2 today) — fetch one big page; the page filters client-side
 *  exactly like mockup/detail-claim.html (instant tab counts). */
export const useComplaints = (page = 0, size = 500) =>
  useQuery({
    queryKey: claimKeys.list(page, size),
    queryFn: () =>
      apiClient
        .get<Envelope<ComplaintRow[]>>('/complaints', { params: { page, size } })
        .then((r) => unwrapPage<ComplaintRow>(r.data)),
  });
