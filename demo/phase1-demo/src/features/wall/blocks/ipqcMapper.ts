import type { TFunction } from 'i18next';
import type { IpqcSummary, IpqcMachine } from '@/api/ipqc/types';
import type { IpqcData } from './BlockIpqc';

/**
 * Wall bar order — matches the mockup's machine ordering left-to-right / top-to-bottom.
 * Every machine in this list is always rendered; ones missing from the DTO show 0/0
 * so the "by machine" list stays visible even in a month with no measurements.
 */
const WALL_ORDER: IpqcMachine[] = ['WELD', 'TAPE', 'COIL', 'ASSY', 'PIN', 'JAM'];

/**
 * Maps IpqcSummary DTO → BlockIpqc display shape.
 *
 * okPercent scale: the backend returns the pass rate OK/(OK+NG) as a 0..1 fraction (e.g. 0.9940).
 * GaugeChart / buildGaugeOption uses max=100 and renders `{value}%` as-is,
 * so BlockIpqc.IpqcData.okPercent must be on the 0..100 scale.
 * We therefore multiply the DTO fraction by 100 here (→ 99.4 renders as "99.4%").
 */
export function toIpqcData(dto: IpqcSummary, t: TFunction): IpqcData {
  const byId = new Map(dto.machines.map((m) => [m.id, m]));
  const machines = WALL_ORDER.map((id) => {
    const m = byId.get(id);
    return { id, name: t('ipqc.machine.' + id), done: m?.done ?? 0, total: m?.total ?? 0 };
  });
  return {
    okPercent: +(dto.okPercent * 100).toFixed(2),
    // "Tổng done/planned". The numerator counts MEASURED LOTS (ok + ng) across every machine — the
    // bars' per-machine done now counts measured lots too, but only for the 6 displayed machines, so
    // this total can sit slightly above their sum (GRIND is measured, not drawn). It is deliberately
    // ok + ng so the readout under the pass-rate gauge agrees with the OK/NG cards beside it;
    // Sát NG is excluded because it OVERLAPS ok and ng and would double-count.
    // Denominator stays the machine plan sum, so this is deliberately cross-source: lots / plan.
    totalDone: dto.okCount + dto.ngCount,
    totalPlanned: machines.reduce((s, m) => s + m.total, 0),
    okCount: dto.okCount,
    warnCount: dto.warnCount,
    ngCount: dto.ngCount,
    machines,
  };
}
