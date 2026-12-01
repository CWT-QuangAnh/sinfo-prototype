import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import IqcShell from '@/pages/iqc/IqcShell';
import { useMoldRetiredUsageHistory } from '@/api/mold/usageHistory';
import type { MoldUsagePoint } from '@/api/mold/types';
import MoldUsageChart from '@/components/charts/MoldUsageChart';
import type { MoldUsageChartData } from '@/components/charts/options/moldUsage';
import { DASH, formatRatio, formatShots } from './format';

/** Period label: '2016' (annual FY2016 column) or '2017-03' (monthly). */
function periodLabel(p: { year: number; month: number | null }): string {
  return p.month == null ? String(p.year) : `${p.year}-${String(p.month).padStart(2, '0')}`;
}

/** Build the axis straight from the data points (annual FY2016 points first, then each month that
 *  actually has data) so the line stays continuous instead of breaking across empty gap-filled months. */
function toChartData(points: MoldUsagePoint[], pcsLabel: string, ratioLabel: string): MoldUsageChartData {
  const labels: string[] = [];
  const pcs: (number | null)[] = [];
  const ratioPct: (number | null)[] = [];
  const pushPct = (r: number | null) => ratioPct.push(r == null ? null : Math.round(r * 1000) / 10);

  const ordered = [...points.filter((p) => p.month == null), ...points.filter((p) => p.month != null)];
  for (const p of ordered) {
    labels.push(periodLabel(p));
    pcs.push(p.deliveredPcs);
    pushPct(p.cumulativeRatio);
  }
  return { labels, pcs, ratioPct, pcsLabel, ratioLabel };
}

export default function MoldUsageHistoryPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const moldId = Number(id);
  const { data, isLoading, isError } = useMoldRetiredUsageHistory(moldId);

  const chart = useMemo(
    () =>
      data
        ? toChartData(data.points, t('mold.usageHistory.legend.pcs'), t('mold.usageHistory.legend.ratio'))
        : null,
    [data, t],
  );

  const shell = (body: React.ReactNode) => (
    <IqcShell
      current={data?.drawingCode ?? t('mold.usageHistory.title')}
      parent={{ label: t('mold.usageHistory.back'), to: '/mold' }}
      backTo="/mold"
      backLabel={t('mold.usageHistory.back')}
    >
      {body}
    </IqcShell>
  );

  if (isLoading) return shell(<div style={{ color: 'var(--muted)' }}>{t('mold.usageHistory.loading')}</div>);
  if (isError || !data) return shell(<div style={{ color: 'var(--danger)' }}>{t('mold.usageHistory.error')}</div>);

  return shell(
    <>
      <div className="flex items-end justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--accent-2)' }}>
            {data.drawingCode}
          </h1>
          <div className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            {[data.partName, data.supplierCode ?? data.supplierName, data.model, data.assetNo]
              .filter(Boolean)
              .join(' · ') || DASH}
          </div>
        </div>
        <div className="flex gap-6 text-sm">
          <div>
            <div style={{ color: 'var(--muted)' }}>{t('mold.usageHistory.stats.received')}</div>
            <div className="font-semibold num">{formatShots(data.receivedPcs)}</div>
          </div>
          <div>
            <div style={{ color: 'var(--muted)' }}>{t('mold.usageHistory.stats.cap')}</div>
            <div className="font-semibold num">{formatShots(data.pcsCap)}</div>
          </div>
          <div>
            <div style={{ color: 'var(--muted)' }}>{t('mold.usageHistory.stats.ratio')}</div>
            <div className="font-semibold">{formatRatio(data.usageRatio)}</div>
          </div>
        </div>
      </div>

      <section className="panel p-4 mb-5">
        {chart && data.points.length > 0 ? (
          <MoldUsageChart data={chart} />
        ) : (
          <div className="center" style={{ color: 'var(--muted)', padding: 40 }}>
            {t('mold.usageHistory.empty')}
          </div>
        )}
      </section>

      <section className="panel overflow-hidden" style={{ maxWidth: 680 }}>
        <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
          <h2 className="font-bold text-base" style={{ color: 'var(--accent-2)' }}>
            {t('mold.usageHistory.table.heading')}
          </h2>
        </div>
        <div style={{ maxHeight: 420, overflow: 'auto' }}>
          <table className="detail">
            <thead>
              <tr>
                <th>{t('mold.usageHistory.table.period')}</th>
                <th className="num">{t('mold.usageHistory.table.pcs')}</th>
                <th className="num">{t('mold.usageHistory.table.ratio')}</th>
              </tr>
            </thead>
            <tbody>
              {data.points.map((p, i) => (
                <tr key={i}>
                  <td className="numeric">{periodLabel(p)}</td>
                  <td className="numeric num">{p.deliveredPcs?.toLocaleString('en-US') ?? DASH}</td>
                  <td className="numeric num">{formatRatio(p.cumulativeRatio)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>,
  );
}
