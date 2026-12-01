import type { PhSummary } from './types';
import { wallQuerySlow } from '../wallQuery';

export const phKeys = {
  summary: () => ['ph', 'summary'] as const,
};

/** PH water-treatment header readout (slow wall cadence — slow-moving aggregate, like useWallTargets). */
export const usePhSummary = () => wallQuerySlow<PhSummary>(phKeys.summary(), '/dashboard/ph/summary');
