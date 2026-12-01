import type { IqcSummary, IqcLotCard } from '@/api/iqc/types';
import type { IqcWallData, LotCard } from './IqcBlock';
import { isRenderable, specText } from './lotCardMapper';

/** ISO "2026-07-05" → "05/07" for the compact "ngày KT" label on the wall card. */
function ddmm(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

function toLot(c: IqcLotCard): LotCard {
  const code = c.dimensionCode?.trim();
  return {
    sku: c.componentCode ?? '',
    // The wall row's name slot shows the SUPPLIER (NCC) by code — IQC is an incoming-quality view, so
    // operators identify a lot by who supplied it. Fall back to partName when the lot carries no
    // supplier code so the row never renders a blank name (mirrors OQC's customer-code slot).
    model: c.supplierCode ?? c.partName ?? '',
    // "Ngày KT" — the lot's inspection date, shown after the supplier code (DD/MM, compact for the wall).
    dateLabel: c.inspectionDate ? ddmm(c.inspectionDate) : undefined,
    // dimensionCode IS the drawing "Vị trí" position (Excel row 25, e.g. "17") → render it as the
    // "#item" prefix to match the mockup; dimensionName ("Mục") is the friendly characteristic label.
    position: code ? `#${code}` : '',
    dimension: c.dimensionName?.trim() ?? '',
    spec: specText(c.nominal, c.lsl, c.usl),
    values: c.values,
    nominal: c.nominal,
    lsl: c.lsl,
    usl: c.usl,
    status: c.status,
    componentId: c.componentId ?? undefined,
    iqcLotId: c.iqcLotId ?? undefined,
    dimensionCode: c.dimensionCode?.trim() || undefined,
  };
}

/**
 * Compose the IQC wall tile view-model from the summary (gauge + 5 KPIs) and the lot-card feed
 * (sparkline rows). `nearNg` is the cận-NG (warn) count, not partial. A card with no numeric
 * tolerance renders as a plain value line (no band); only a card with zero samples is dropped.
 *
 * `summary` is optional: the lot-card list is month-independent and must stay visible even while the
 * summary is still loading or errored — in that case the gauge/KPIs read 0 rather than hiding the
 * whole tile.
 */
export function toIqcData(summary: IqcSummary | undefined, cards: IqcLotCard[]): IqcWallData {
  return {
    // Wall IQC reads everything from the arrival schedule (iqc_arrivals) except △, which is the
    // measured-lot warn count (iqc_lots) — the arrival sheet carries no near-NG signal.
    okPercent: summary?.arrivalOkPercent ?? 0,
    kpis: {
      plan: summary?.plannedCount ?? 0,
      received: summary?.receivedCount ?? 0,
      // Chờ KT on the wall = received to date − OK − NG: lots that have arrived but carry no verdict
      // yet. Clamped at 0 because received counts by "Ngày thực tế nhận" while OK/NG count the
      // required-date population, so the difference can dip below zero early in a month.
      waiting: Math.max(
        0,
        (summary?.receivedCount ?? 0) - (summary?.arrivalOkCount ?? 0) - (summary?.arrivalNgCount ?? 0),
      ),
      ok: summary?.arrivalOkCount ?? 0,
      ng: summary?.arrivalNgCount ?? 0,
      nearNg: summary?.warnCount ?? 0,
    },
    lots: cards.filter(isRenderable).map(toLot),
  };
}
