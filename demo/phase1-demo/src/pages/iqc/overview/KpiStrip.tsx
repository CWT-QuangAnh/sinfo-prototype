import { useTranslation } from 'react-i18next';
import KpiCard from '@/components/common/KpiCard';
import { IqcLotResult } from '@/api/iqc/types';

/**
 * Monthly IQC summary numbers, ported 1:1 from mockup/detail-iqc.html's #kpi-strip
 * (5 cards: plan / ok / ng / near-NG warn / missing-Cav). Presentational only —
 * a later task wires the real numbers via useIqcSummary; `data` may be null until then.
 */
export interface KpiData {
  plan: number;
  ok: number;
  ng: number;
  warn: number;
  cavMissing: number | null;
}

interface Props {
  data: KpiData | null;
  /** Jump to the checklist tab pre-filtered by "Đánh giá" (the bucket the number counts). */
  onOpenChecklist: (result: IqcLotResult) => void;
  /** Jump to the "Mã thiếu Cav" tab. */
  onOpenCav: () => void;
}

const DASH = '—';

export default function KpiStrip({ data, onOpenChecklist, onOpenCav }: Props) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-5 gap-4 mb-6" data-testid="iqc-kpi-strip">
      {/* "Lô về kế hoạch" counts the arrivals already listed on this very tab — there is nowhere
          to drill down to, so it stays a plain card. */}
      <KpiCard
        label={t('iqc.overview.kpi.plan')}
        value={data ? data.plan : DASH}
        card="stat-card-cyan"
        tone="glow-cyan"
        testid="iqc-kpi-plan"
      />
      <KpiCard
        label={t('iqc.overview.kpi.ok')}
        value={data ? data.ok : DASH}
        card="stat-card-green"
        tone="glow-green"
        testid="iqc-kpi-ok"
        onClick={() => onOpenChecklist('ok')}
        title={t('iqc.overview.kpi.drill_checklist')}
      />
      <KpiCard
        label={t('iqc.overview.kpi.ng')}
        value={data ? data.ng : DASH}
        card="stat-card-red"
        tone="glow-red"
        testid="iqc-kpi-ng"
        onClick={() => onOpenChecklist('ng')}
        title={t('iqc.overview.kpi.drill_checklist')}
      />
      <KpiCard
        label={t('iqc.overview.kpi.warn')}
        value={data ? data.warn : DASH}
        card="stat-card-yellow"
        tone="glow-yellow"
        testid="iqc-kpi-warn"
        onClick={() => onOpenChecklist('warn')}
        title={t('iqc.overview.kpi.drill_checklist')}
      />
      <KpiCard
        label={t('iqc.overview.kpi.cav_missing')}
        value={data == null || data.cavMissing == null ? DASH : data.cavMissing}
        card="stat-card-red"
        tone="glow-red"
        testid="iqc-kpi-cav"
        onClick={onOpenCav}
        title={t('iqc.overview.kpi.drill_cav')}
      />
    </div>
  );
}
