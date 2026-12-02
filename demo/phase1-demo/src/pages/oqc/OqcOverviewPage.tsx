import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useHashTab } from '@/hooks/useHashTab';
import LiveTabButton from '@/components/common/LiveTabButton';
import { useOqcSummary } from '@/api/oqc/lots';
import IqcShell from '../iqc/IqcShell';
import { buildMonthOptions } from '../iqc/overview/months';
import OqcKpiStrip, { OqcKpiData } from './overview/OqcKpiStrip';
import OqcListPane from './overview/OqcListPane';
import OqcSpcPane from './overview/OqcSpcPane';
import OqcFeedPane from './overview/OqcFeedPane';

type TabKey = 'list' | 'spc' | 'feed';

/** Tabs in the left group of the tab bar; `feed` sits after the divider (live). */
const REPORT_TABS: TabKey[] = ['list', 'spc'];
const ALL_TABS: TabKey[] = ['list', 'spc', 'feed'];

/**
 * OQC overview ("Chi tiết OQC") — a single dark screen with a 3-tab bar (Danh sách đo / SPC / Đo mới
 * nhất), ported from mockup/detail-oqc.html and mirroring IqcOverviewPage. Replaces the SP1 minimal
 * /oqc list in place. The KPI strip + List pane show real data now; SPC and Feed are honest
 * empty-states until their backend endpoints land. Only the active pane renders.
 */
export default function OqcOverviewPage() {
  const { t } = useTranslation();
  const { tab, selectTab } = useHashTab(ALL_TABS, 'list');
  const navigate = useNavigate();
  const location = useLocation();

  // KPI strip uses the current month (the list tab owns its own independent date filter).
  const months = useMemo(() => buildMonthOptions(), []);
  const [month] = useState(months[0].value);
  const summary = useOqcSummary(month);
  const kpi: OqcKpiData | null = summary.data
    ? {
        plan: summary.data.plannedCount,
        ok: summary.data.okCount,
        ng: summary.data.ngCount,
        warn: summary.data.warnCount,
      }
    : null;

  return (
    <IqcShell current="OQC">
      <div className="flex items-end justify-between mb-6 flex-wrap gap-3">
        <h1 className="text-2xl font-bold page-title">
          {t('oqc.overview.title')}{' '}
          <span style={{ color: 'var(--muted)', fontWeight: 500, fontSize: 16 }}>
            — {t('oqc.overview.subtitle')}
          </span>
        </h1>
        <div className="flex items-center gap-2">
          {REPORT_TABS.map((k) => (
            <button key={k} onClick={() => selectTab(k)} className={`tab ${tab === k ? 'active' : ''}`}>
              {t(`oqc.overview.tab.${k}`)}
            </button>
          ))}
          <div style={{ flex: '1 1 auto' }} />
          <LiveTabButton
            active={tab === 'feed'}
            onClick={() => selectTab('feed')}
            label={t('oqc.overview.tab.feed')}
            title={t('oqc.feed_hint')}
          />
        </div>
      </div>

      {/* KPI strip — monthly summary, shown on the list tab only (per mockup). */}
      {tab === 'list' && (
        <OqcKpiStrip
          data={kpi}
          // The list pane owns the Đánh giá filter, so the click is handed over as `?result=` —
          // the same contract the wall's △ card uses. The pane applies it and strips the param.
          onFilterResult={(result) => navigate(`?result=${result}${location.hash}`)}
        />
      )}

      {tab === 'list' && <OqcListPane />}
      {tab === 'spc' && <OqcSpcPane />}
      {tab === 'feed' && <OqcFeedPane />}
    </IqcShell>
  );
}
