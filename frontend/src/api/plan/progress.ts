import { PlanProgress, PlanVertical } from './types';
import { wallQuerySlow } from '../wallQuery';

export const planKeys = {
  progress: (month?: string) => ['plan', 'progress', month ?? 'current'] as const,
  // vertical is part of the key: IQC and OQC are two different notes on the same day, so a shared key
  // would serve one vertical's note into the other's modal.
  dayNote: (date: string, vertical: PlanVertical) => ['plan', 'note', date, vertical] as const,
};

/** Block-06 "Số lô đo theo kế hoạch" per-day series. Auto-refreshes at the Wall slow cadence. */
export const usePlanProgress = (month?: string) =>
  wallQuerySlow<PlanProgress>(planKeys.progress(month), '/dashboard/plan-progress', month ? { month } : {});
