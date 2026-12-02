import { useTranslation } from 'react-i18next';

/**
 * Trend pane — honest empty-state.
 * Quality trend charts are deferred to a later phase; the mockup itself hides
 * this tab by default (display:none). No chart series are fabricated here.
 */
export default function TrendPane() {
  const { t } = useTranslation();
  return (
    <section data-testid="iqc-pane-trend">
      <div className="panel p-6">
        <h3
          className="text-sm font-semibold uppercase tracking-wider mb-4"
          style={{ color: 'var(--muted)' }}
        >
          {t('iqc.overview.trend.title')}
        </h3>
        <div
          className="text-sm text-center py-8"
          style={{ color: 'var(--muted)' }}
        >
          {t('iqc.overview.trend.empty')}
        </div>
      </div>
    </section>
  );
}
