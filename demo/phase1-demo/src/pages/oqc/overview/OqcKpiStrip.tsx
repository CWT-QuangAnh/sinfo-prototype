import { useTranslation } from 'react-i18next';
import KpiCard from '@/components/common/KpiCard';
import { OqcLotResult } from '@/api/oqc/types';

/**
 * Monthly OQC summary numbers for the overview, ported from detail-oqc.html's KPI strip.
 * Four cards: plan / OK / NG / near-NG (warn). OQC has no "missing Cav" metric (that is IQC-only),
 * so unlike the IQC KpiStrip there are 4 cards, not 5. Presentational; `data` may be null while loading.
 */
export interface OqcKpiData {
  plan: number;
  ok: number;
  ng: number;
  warn: number;
}

const DASH = '—';

interface Props {
  data: OqcKpiData | null;
  /** Narrow the list below to the "Đánh giá" bucket this number counts. */
  onFilterResult: (result: OqcLotResult) => void;
}

export default function OqcKpiStrip({ data, onFilterResult }: Props) {
  const { t } = useTranslation();
  const drill = t('oqc.overview.kpi.drill_list');
  return (
    <div className="grid grid-cols-4 gap-4 mb-6" data-testid="oqc-kpi-strip">
      {/* "Kế hoạch" is the unfiltered total already shown by the list below — no slice to drill into. */}
      <KpiCard label={t('oqc.overview.kpi.plan')} value={data ? data.plan : DASH} card="stat-card-cyan" tone="glow-cyan" testid="oqc-kpi-plan" />
      <KpiCard label={t('oqc.overview.kpi.ok')} value={data ? data.ok : DASH} card="stat-card-green" tone="glow-green" testid="oqc-kpi-ok" onClick={() => onFilterResult('ok')} title={drill} />
      <KpiCard label={t('oqc.overview.kpi.ng')} value={data ? data.ng : DASH} card="stat-card-red" tone="glow-red" testid="oqc-kpi-ng" onClick={() => onFilterResult('ng')} title={drill} />
      <KpiCard label={t('oqc.overview.kpi.warn')} value={data ? data.warn : DASH} card="stat-card-yellow" tone="glow-yellow" testid="oqc-kpi-warn" onClick={() => onFilterResult('warn')} title={drill} />
    </div>
  );
}
