import { useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useHashTab } from '@/hooks/useHashTab';
import LiveTabButton from '@/components/common/LiveTabButton';
import { useIqcSummary } from '@/api/iqc/lots';
import { useCavDiscrepancy } from '@/api/iqc/cav';
import { IqcLotResult } from '@/api/iqc/types';
import IqcShell from './IqcShell';
import KpiStrip, { KpiData } from './overview/KpiStrip';
import { buildMonthOptions } from './overview/months';
import ChecklistPane from './overview/ChecklistPane';
import SpcPane from './overview/SpcPane';
import CavPane from './overview/CavPane';
import TrendPane from './overview/TrendPane';
import FeedPane from './overview/FeedPane';
import InitialEvalPane from './overview/InitialEvalPane';

type TabKey = 'checklist' | 'spc' | 'cav' | 'trend' | 'feed' | 'eval';

/**
 * Visible report tabs in the left group of the tab bar.
 * `trend` is intentionally excluded here — per mockup/detail-iqc.html line 194 the trend
 * tab button has style="display:none;" (trend deferred this session; pane kept reachable
 * by hash for future use).
 */
const REPORT_TABS: TabKey[] = ['checklist', 'spc', 'cav', 'eval'];

/**
 * Full set of all valid tab keys — used by `tabFromHash` and `PaneFor` so that `#trend`
 * still resolves to TrendPane even though its button is hidden in the tab bar.
 */
const ALL_TABS: TabKey[] = ['checklist', 'spc', 'cav', 'trend', 'feed', 'eval'];

// The month-scoped panes (checklist, cav) take the shared URL-backed month and are rendered
// directly below. The remaining panes are zero-arg (SPC scopes by date range, the feed shows the latest
// readings, trend is a hidden stub) and dispatched here by tab.
type ZeroArgTab = 'spc' | 'trend' | 'feed';
const PANES: Record<ZeroArgTab, () => JSX.Element> = {
  spc: SpcPane,
  trend: TrendPane,
  feed: FeedPane,
};

/** Renders one of the zero-arg (non-month-scoped) panes. */
function PaneFor({ tab }: { tab: ZeroArgTab }) {
  const Pane = PANES[tab];
  return <Pane />;
}

/**
 * Monthly IQC overview — a single dark screen with a tab bar and a 5-card KPI strip.
 * The KPI strip sits on the `checklist` ("Danh sách đo") tab, which is also the default: the arrivals
 * tab it used to head was dropped, so the measured-lot list is now the screen's entry point and the
 * only place the monthly numbers can be clicked through to. Only the active pane renders.
 */
export default function IqcOverviewPage() {
  const { t } = useTranslation();
  const { tab, selectTab } = useHashTab(ALL_TABS, 'checklist');

  // The KPI strip and the list pane share one month (the list's `Tháng` selector), defaulting to the
  // current calendar month — the detail mirrors the wall, which is scoped to the current month.
  // Month lives in the URL (not local state) so navigating into a phiếu and pressing back restores
  // the month the inspector was viewing, instead of snapping to the current month. The default month
  // omits the param to keep the URL clean. The list pane's filters/page share this same query string.
  const months = useMemo(() => buildMonthOptions(), []);
  const currentMonth = months[0].value;
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const month = searchParams.get('month') ?? currentMonth;
  // Update only the query string but PRESERVE the hash — the active tab lives in the hash
  // (useHashTab). react-router's setSearchParams drops the hash, which snapped the screen back to
  // the default tab whenever the month was changed from another tab.
  const setMonth = (m: string) => {
    const next = new URLSearchParams(searchParams);
    if (m === currentMonth) next.delete('month');
    else next.set('month', m);
    next.delete('page'); // a month change returns the list to its first page
    const search = next.toString();
    navigate({ search: search ? `?${search}` : '', hash: location.hash }, { replace: true });
  };

  const summary = useIqcSummary(month);
  const cav = useCavDiscrepancy(month);
  const cavMissing = cav.data?.missingCodeCount ?? null;
  const kpi: KpiData | null = summary.data
    ? {
        plan: summary.data.plannedCount,
        ok: summary.data.okCount,
        ng: summary.data.ngCount,
        warn: summary.data.warnCount,
        cavMissing,
      }
    : null;

  // KPI drill-downs: each circled number is a filtered slice of another tab, so clicking it lands on
  // that tab with the filter already applied — the same `?ckResult=`/hash contract the wall's △ card
  // uses. The chosen month is preserved (it scopes both the KPI and the destination pane); the
  // list pane's own NCC/SKU/page params are dropped so the destination isn't silently narrowed.
  const openChecklist = (result: IqcLotResult) => {
    const next = new URLSearchParams();
    if (month !== currentMonth) next.set('month', month);
    next.set('ckResult', result);
    navigate({ search: `?${next.toString()}`, hash: '#checklist' });
  };
  const openCav = () => {
    const next = new URLSearchParams();
    if (month !== currentMonth) next.set('month', month);
    const search = next.toString();
    navigate({ search: search ? `?${search}` : '', hash: '#cav' });
  };

  return (
    <IqcShell current="IQC">
      {/* Page header + tabs */}
      <div className="flex items-end justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold page-title">
            {t('iqc.overview.title')}{' '}
            <span style={{ color: 'var(--muted)', fontWeight: 500, fontSize: 16 }}>
              — {t('iqc.overview.subtitle')}
            </span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {REPORT_TABS.map((k) => (
            <button
              key={k}
              onClick={() => selectTab(k)}
              className={`tab ${tab === k ? 'active' : ''}`}
            >
              {t(`iqc.overview.tab.${k}`)}
              {k === 'cav' && cavMissing != null && cavMissing > 0 && (
                <span
                  className="numeric ml-1"
                  style={{ color: 'var(--danger)' }}
                  data-testid="cav-tab-count"
                >
                  ({cavMissing})
                </span>
              )}
            </button>
          ))}
          <div style={{ flex: '1 1 auto' }} />
          <LiveTabButton
            active={tab === 'feed'}
            onClick={() => selectTab('feed')}
            label={t('iqc.overview.tab.feed')}
            title={t('iqc.feed_hint')}
          />
        </div>
      </div>

      {/* KPI strip — monthly summary, shown on the "Danh sách đo" tab only: its OK/NG/Sát NG cards
          filter that very list, so they belong above it and nowhere else. */}
      {tab === 'checklist' && (
        <KpiStrip data={kpi} onOpenChecklist={openChecklist} onOpenCav={openCav} />
      )}

      {/* Active pane only. The two month-scoped panes (checklist/cav) share the one URL-backed
          month so a chosen month carries across them; the rest are zero-arg. */}
      {tab === 'checklist' && <ChecklistPane month={month} onMonthChange={setMonth} />}
      {tab === 'cav' && <CavPane month={month} onMonthChange={setMonth} />}
      {tab === 'eval' && <InitialEvalPane />}
      {(tab === 'spc' || tab === 'trend' || tab === 'feed') && <PaneFor tab={tab} />}
    </IqcShell>
  );
}
