import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import BlockFrame from './BlockFrame';
import BlockEmptyState from './BlockEmptyState';
import LotCardBlock from './LotCardBlock';
import { planProgressValue, PLAN_WEIGHT, NARROW_WEIGHT } from './KpiStrip';
import TargetCaption from './TargetCaption';
import { monthBadge } from './monthBadge';
import type { IqcWallData, LotCard } from './IqcBlock';
import type { ComparisonOp } from '@/api/settings/operator';

// OQC has the same data shape as IQC — reuse the type.
export type OqcWallData = IqcWallData;

interface Props {
  data: OqcWallData | null;
  gridArea: string;
  target?: number;
  operator?: ComparisonOp;
}

/** OQC OK% target from settings. Falls back to the mockup default while it loads. */
const DEFAULT_TARGET = 100;

export default function BlockOqc({ data, gridArea, target = DEFAULT_TARGET, operator = 'EQ' }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const openDetail = () => navigate('/oqc');
  const openSpc = (lot: LotCard) => {
    if (lot.componentId == null || lot.dimensionId == null) return;
    const params = new URLSearchParams({
      spcComponent: String(lot.componentId),
      spcDim: String(lot.dimensionId),
      spcRange: 'this_month',
    });
    navigate(`/oqc?${params.toString()}#spc`);
  };
  // Each verdict card drills into the lots list already narrowed to that Đánh giá — landing on the
  // unfiltered list would make the reader re-derive the rows the card just counted.
  //
  // KNOWN GAP (accepted, do not "fix" by silently reworking the summary): OK/NG here are plan rows
  // from File 1's "KẾT QUẢ" column (OqcSummaryService), while the list counts MEASURED lots — July
  // 2026 reads OK 132 on the card and 88 rows in the list. IQC deliberately went the other way and
  // made its cards lot-sourced; OQC keeps the plan's verdict as the headline number because that
  // column is the factory's own count.
  //
  // △ is measured lots, but gated on the same plan verdict: only a lot whose KẾT QUẢ already reads
  // OK/NG counts, so a △ on a lot still blank/"Đang Ktra" is not shown beside the four plan cards.
  // Card and list share that gate (OqcLotRepository#summaryCounts and the WARN bucket of
  // #searchWithArrivalStatus) — change one and you must change the other.
  const openList = (result: 'ok' | 'ng' | 'warn') => () => navigate(`/oqc?result=${result}#list`);

  if (data == null) {
    return (
      <BlockFrame
        num={4}
        title={t('wall.block.oqc')}
        sub={monthBadge(t)}
        gridArea={gridArea}
        state="ready"
        arrow={t('wall.detail')}
        onActivate={openDetail}
      >
        <BlockEmptyState />
      </BlockFrame>
    );
  }

  return (
    <LotCardBlock
      num={4}
      title={t('wall.block.oqc')}
      sub={monthBadge(t)}
      arrow={t('wall.detail')}
      gridArea={gridArea}
      onActivate={openDetail}
      onLotClick={openSpc}
      showHistogram
      gaugeValue={data.okPercent}
      gaugeCaption={<TargetCaption i18nKey="wall.oqc.target" value={target} operator={operator} />}
      kpis={[
        {
          label: t('wall.oqc.kpi_plan'),
          // "arrived / plan": OK+NG+Chờ KT against the month's plan (mirrors IQC's KẾ HOẠCH card).
          value: planProgressValue(data.kpis.ok + data.kpis.ng + data.kpis.waiting, data.kpis.plan),
          tone: 'plan',
          weight: PLAN_WEIGHT,
        },
        { label: t('wall.oqc.kpi_ok'), value: data.kpis.ok, tone: 'green', onClick: openList('ok') },
        {
          label: t('wall.oqc.kpi_ng'),
          value: data.kpis.ng,
          tone: 'red',
          weight: NARROW_WEIGHT,
          pulse: data.kpis.ng > 0,
          onClick: openList('ng'),
        },
        { label: t('wall.oqc.kpi_waiting'), value: data.kpis.waiting, tone: 'pending' },
        {
          label: <span className="glow-yellow" style={{ fontSize: 20, lineHeight: 1, fontWeight: 700 }}>△</span>,
          value: data.kpis.nearNg,
          tone: 'yellow',
          weight: NARROW_WEIGHT,
          onClick: openList('warn'),
        },
      ]}
      lots={data.lots}
    />
  );
}
