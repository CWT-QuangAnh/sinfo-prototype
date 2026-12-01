// Presentation-only. Live data wired by docs/superpowers/plans/2026-06-09-b-iqc-overview.md Phase 5a.
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import BlockFrame from './BlockFrame';
import BlockEmptyState from './BlockEmptyState';
import LotCardBlock from './LotCardBlock';
import TargetCaption from './TargetCaption';
import { monthBadge } from './monthBadge';
import { planProgressValue, PLAN_WEIGHT, NARROW_WEIGHT } from './KpiStrip';
import type { ComparisonOp } from '@/api/settings/operator';

export interface LotCard {
  sku: string;
  model: string;
  position: string;
  dimension: string;
  spec: string;
  values: number[];
  // null when the dimension has no numeric tolerance window — the card then renders as a plain line
  // (no band / OOS dots) instead of being dropped.
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
  status: 'ok' | 'warn' | 'ng';
  /** SPC deep-link ids (present when the source card carried them). */
  componentId?: number;
  /** IQC only — pins the SPC pane's lot so the dimension-code resolves. */
  iqcLotId?: number;
  /** OQC only — the numeric dimension id the OQC SPC pane selects by. */
  dimensionId?: number;
  /** Dimension code (IQC SPC selects by code). Kept as a dedicated field, not only inside `position`. */
  dimensionCode?: string;
  /** OQC only — the lot number, shown after the customer code on the wall card. */
  lotNo?: string;
  /** IQC only — the inspection date ("ngày KT"), shown after the supplier code on the wall card. */
  dateLabel?: string;
}

export interface IqcWallData {
  okPercent: number;
  kpis: {
    plan: number;
    /** IQC only — KẾ HOẠCH numerator: lots by "Ngày thực tế nhận" to date. OQC omits it. */
    received?: number;
    waiting: number;
    ok: number;
    ng: number;
    nearNg: number;
  };
  lots: LotCard[];
}

interface Props {
  data: IqcWallData | null;
  gridArea: string;
  target?: number;
  operator?: ComparisonOp;
}

/** IQC OK% target from settings. Falls back to the mockup default while it loads. */
const DEFAULT_TARGET = 99;

export default function IqcBlock({ data, gridArea, target = DEFAULT_TARGET, operator = 'GTE' }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const openDetail = () => navigate('/iqc');
  const openSpc = (lot: LotCard) => {
    if (lot.componentId == null || !lot.dimensionCode) return;
    const params = new URLSearchParams({
      spcComponent: String(lot.componentId),
      spcDim: lot.dimensionCode,
      spcRange: 'this_month',
    });
    if (lot.iqcLotId != null) params.set('spcLot', String(lot.iqcLotId));
    navigate(`/iqc?${params.toString()}#spc`);
  };
  // Each verdict count is a slice of the same "Danh sách đo" list, so its card drills into that list
  // ALREADY narrowed to that Đánh giá — landing on the unfiltered list would make the reader
  // re-derive the very rows the card just counted. The three cards and the list read the same
  // buckets (status OK / status NG / warnCount>0), so the row count matches the number clicked.
  const openChecklist = (result: 'ok' | 'ng' | 'warn') => () =>
    navigate(`/iqc?ckResult=${result}#checklist`);

  if (data == null) {
    return (
      <BlockFrame
        num={3}
        title={t('wall.block.iqc')}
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
      num={3}
      title={t('wall.block.iqc')}
      sub={monthBadge(t)}
      arrow={t('wall.detail')}
      gridArea={gridArea}
      onActivate={openDetail}
      onLotClick={openSpc}
      showHistogram
      gaugeValue={data.okPercent}
      gaugeCaption={<TargetCaption i18nKey="wall.iqc.target" value={target} operator={operator} />}
      kpis={[
        {
          label: t('wall.iqc.kpi_plan'),
          // "received to date / month plan": the numerator is lots by "Ngày thực tế nhận", its own
          // count — NOT OK + NG + Chờ KT (those stay on the required_date population).
          value: planProgressValue(data.kpis.received ?? 0, data.kpis.plan),
          tone: 'plan',
          weight: PLAN_WEIGHT,
        },
        { label: t('wall.iqc.kpi_ok'), value: data.kpis.ok, tone: 'green', onClick: openChecklist('ok') },
        {
          label: t('wall.iqc.kpi_ng'),
          value: data.kpis.ng,
          tone: 'red',
          weight: NARROW_WEIGHT,
          pulse: data.kpis.ng > 0,
          onClick: openChecklist('ng'),
        },
        { label: t('wall.iqc.kpi_waiting'), value: data.kpis.waiting, tone: 'pending' },
        {
          label: <span className="glow-yellow" style={{ fontSize: 20, lineHeight: 1, fontWeight: 700 }}>△</span>,
          value: data.kpis.nearNg,
          tone: 'yellow',
          weight: NARROW_WEIGHT,
          onClick: openChecklist('warn'),
        },
      ]}
      lots={data.lots}
    />
  );
}
