import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrap } from '@/api/envelope';
import type { Envelope } from '@/types/api';
import { planKeys } from './progress';
import type { PlanDayNote, PlanVertical } from './types';

/** The API takes the vertical as an enum param — lowercase in the UI, uppercased on the wire. */
const url = (date: string, vertical: PlanVertical) =>
  `/plan/days/${date}/note?vertical=${vertical.toUpperCase()}`;

export const usePlanDayNote = (date: string, vertical: PlanVertical) =>
  useQuery({
    queryKey: planKeys.dayNote(date, vertical),
    queryFn: () =>
      apiClient.get<Envelope<PlanDayNote>>(url(date, vertical)).then((r) => unwrap(r.data)),
  });

export const useSavePlanDayNote = (date: string, vertical: PlanVertical) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (note: string) =>
      apiClient
        .put<Envelope<PlanDayNote>>(url(date, vertical), { note })
        .then((r) => unwrap(r.data)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: planKeys.dayNote(date, vertical) });
      // the day list carries the note — refetch it or the "Ghi chú" column stays stale until the next poll
      qc.invalidateQueries({ queryKey: ['plan', 'progress'] });
    },
  });
};
