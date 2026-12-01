import { useTranslation } from 'react-i18next';
import EChart from './EChart';
import { buildCpkTrendOption, CpkTrendData } from './options/cpkTrend';

/**
 * Cpk-over-time. The line bridges lots that have no Cpk (constant readings → σ=0), so the caption below
 * must state how many were skipped — otherwise the bridged line reads as if every lot were plotted.
 */
export default function CpkTrendChart({ data, height = 220 }: { data: CpkTrendData; height?: number }) {
  const { t } = useTranslation();
  const missing = data.cpks.filter((c) => c == null).length;
  return (
    <>
      <EChart option={buildCpkTrendOption(data)} height={height} />
      {missing > 0 && (
        <p
          data-testid="cpk-trend-null-note"
          className="mt-2 text-xs"
          style={{ color: 'var(--muted)' }}
        >
          {t('common.spc.cpk_null_lots', { n: missing, total: data.cpks.length })}
        </p>
      )}
    </>
  );
}
