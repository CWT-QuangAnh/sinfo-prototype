import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import { btclKeys } from './summary';
import type { BtclIncidentRow } from './types';

/** Dataset is tiny (a handful of incidents) — fetch the whole list once; the page filters
 *  client-side (instant tab/supplier/category counts). Plain list envelope, so use unwrap. */
export const useBtclList = () =>
  useQuery({
    queryKey: btclKeys.list(),
    queryFn: () =>
      apiClient
        .get<Envelope<BtclIncidentRow[]>>('/btcl')
        .then((r) => unwrap(r.data)),
  });
