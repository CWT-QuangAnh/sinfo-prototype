import type { OqcSummary, OqcLotCard } from '@/api/oqc/types';
import type { IqcWallData, LotCard } from './IqcBlock';
import { isRenderable, specText } from './lotCardMapper';

function toLot(c: OqcLotCard): LotCard {
  const code = c.dimensionCode?.trim();
  const group = c.groupName?.trim();
  const name = c.dimensionName?.trim() ?? '';
  return {
    sku: c.componentCode ?? '',
    // The wall row's name slot shows the CUSTOMER (khách hàng), not the part name — OQC is an
    // outgoing-quality view, so operators identify a lot by who it ships to. Fall back to partName
    // when the lot carries no customer (older fixtures) so the row never renders a blank name.
    model: c.customerCode ?? c.partName ?? '',
    // Unlike IQC (where dimensionCode is a short numeric "Vị trí" distinct from the name), OQC's
    // drawing dimensionCode is usually the descriptive name itself (e.g. "Chiều dài dây"). Prefer the
    // sheet group ("Phần cắt D") for the prefix slot — that is what tells two same-named items apart;
    // fall back to the code, and only when it ADDS information (differs from the friendly name),
    // otherwise it duplicates the dimension label ("#Chiều dài dây · Chiều dài dây").
    position: group ? `#${group}` : code && code !== name ? `#${code}` : '',
    dimension: name,
    spec: specText(c.nominal, c.lsl, c.usl),
    values: c.values,
    nominal: c.nominal,
    lsl: c.lsl,
    usl: c.usl,
    status: c.status,
    componentId: c.componentId ?? undefined,
    dimensionId: c.dimensionId ?? undefined,
    lotNo: c.lotNo ?? undefined,
  };
}

/**
 * Compose the OQC wall tile view-model from the summary (gauge + 5 KPIs) and the lot-card feed
 * (sparkline rows). Shares the IqcWallData shape (BlockOqc reuses LotCardBlock). `nearNg` is the
 * cận-NG (warn) count, not partial. A card with no numeric tolerance renders as a plain value line
 * (no band); only a card with zero samples is dropped.
 *
 * `summary` is optional: the lot-card list is month-independent and must stay visible even while the
 * summary is still loading or errored — in that case the gauge/KPIs read 0 rather than hiding the
 * whole tile.
 */
export function toOqcData(summary: OqcSummary | undefined, cards: OqcLotCard[]): IqcWallData {
  return {
    okPercent: summary?.okPercent ?? 0,
    kpis: {
      plan: summary?.plannedCount ?? 0,
      waiting: summary?.waitingCount ?? 0,
      ok: summary?.okCount ?? 0,
      ng: summary?.ngCount ?? 0,
      nearNg: summary?.warnCount ?? 0,
    },
    lots: cards.filter(isRenderable).map(toLot),
  };
}
