import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrapPage } from '../envelope';
import { moldKeys } from './summary';
import type { MoldRow } from './types';

/** Volume is tiny (110 molds) — fetch one big page; the /mold page filters client-side
 *  exactly like mockup/detail-mold.html (instant tab counts). */
export const useMolds = (page = 0, size = 500) =>
  useQuery({
    queryKey: moldKeys.list(page, size),
    queryFn: () =>
      apiClient
        .get<Envelope<MoldRow[]>>('/molds', { params: { page, size } })
        .then((r) => unwrapPage<MoldRow>(r.data)),
  });
