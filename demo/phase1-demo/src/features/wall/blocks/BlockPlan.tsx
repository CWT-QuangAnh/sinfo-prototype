import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import BlockEmptyState from './BlockEmptyState';
import { StatusChip } from './primitives';
import type { Tone } from './primitives';

/** One vertical's plan/done/in-progress for a single day, with the status of THAT vertical alone. */
export interface PlanLane {
  plan: number;
  done: number;
  inProgress: number;
  status: { tone: Tone; text: string };
}

export interface PlanDay {
  date: string;
  /** Drives the "HÔM NAY" badge — and nothing else; the status gate lives in planStatus.ts. */
  isToday: boolean;
  iqc: PlanLane;
  oqc: PlanLane;
}

export interface PlanData {
  days: PlanDay[];
}

/** Shared column track for the caption row and every lane row, so numbers sit under their labels. */
const LANE_GRID = '30px 1fr 1fr 1fr 1fr 68px';

/** 34px is the measured ceiling: at that size a three-digit value renders 61.4px into a 61px column.
 *  Values of 3+ digits step down so a busy day cannot break the grid; 1-2 digits (every day in the
 *  real data) keep the full size. */
function digitSize(n: number): number {
  return String(n).length >= 3 ? 27 : 34;
}

function Num({ value, color }: { value: number; color: string }) {
  return (
    <span
      className="numeric"
      style={{ fontSize: digitSize(value), fontWeight: 700, textAlign: 'center', color, lineHeight: 1.02 }}
    >
      {value}
    </span>
  );
}

/**
 * One lane: label, the four counts, its status chip, and a two-segment progress bar beneath.
 *
 * Colour: đã đo and đang đo are the SAME cyan hue at two strengths, not two different hues. Every
 * other hue on the wall is owned by a verdict (green OK, orange △, red NG, pale yellow chờ KT), and
 * these two are quantities, not verdicts — spending a verdict hue on them would make a full bar read
 * as "all passed" when it only ever means "measured". The chip, never the bar, carries status.
 * "Còn" stays muted for the same reason: the chip already colours the shortfall.
 */
function LaneRow({ label, lane }: { label: string; lane: PlanLane }) {
  const rest = Math.max(0, lane.plan - lane.done - lane.inProgress);
  const pctDone = lane.plan > 0 ? Math.min(100, (lane.done / lane.plan) * 100) : 0;
  const pctProg = lane.plan > 0 ? Math.min(100 - pctDone, (lane.inProgress / lane.plan) * 100) : 0;
  return (
    <>
      <div className="grid items-center" style={{ gridTemplateColumns: LANE_GRID, gap: 4 }}>
        <span className="font-bold" style={{ fontSize: 13, letterSpacing: '0.06em', color: 'var(--muted)' }}>
          {label}
        </span>
        <Num value={lane.done} color="var(--accent)" />
        <Num value={lane.inProgress} color="rgba(56,189,248,0.75)" />
        <Num value={rest} color="var(--muted-2)" />
        <Num value={lane.plan} color="var(--plan)" />
        <span className="flex justify-end">
          <StatusChip tone={lane.status.tone}>{lane.status.text}</StatusChip>
        </span>
      </div>
      {/* Indented to start under the first number column so the bar reads as belonging to the row. */}
      <div style={{ margin: '6px 72px 12px 34px' }}>
        <span
          className="rounded-full overflow-hidden flex"
          style={{ height: 8, background: 'rgba(255,255,255,0.13)' }}
        >
          <span className="block h-full" style={{ width: `${pctDone}%`, background: 'var(--accent)' }} />
          <span className="block h-full" style={{ width: `${pctProg}%`, background: 'rgba(56,189,248,0.42)' }} />
        </span>
      </div>
    </>
  );
}

export default function BlockPlan({ data, gridArea }: { data: PlanData | null; gridArea: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const openDetail = () => navigate('/plan');
  return (
    <section
      className="panel p-5 flex flex-col clickable cursor-pointer"
      style={{ gridArea }}
      onClick={openDetail}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') openDetail();
      }}
    >
      <h2 className="panel-title text-2xl">
        {t('wall.block.plan')}
        {/* The legend explains the BAR's two segments — the only place a colour needs decoding. */}
        <span className="flex items-center gap-3 ml-auto text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          <span className="flex items-center gap-1.5">
            <span style={{ display: 'inline-block', width: 9, height: 8, background: 'var(--accent)', borderRadius: 2 }} />
            {t('wall.plan.legend_done')}
          </span>
          <span className="flex items-center gap-1.5">
            <span style={{ display: 'inline-block', width: 9, height: 8, background: 'rgba(56,189,248,0.42)', borderRadius: 2 }} />
            {t('wall.plan.legend_inprogress')}
          </span>
        </span>
      </h2>

      <div className="flex-1 min-h-0 flex flex-col">
        {data ? (
          <div className="flex-1 flex flex-col justify-around">
            {data.days.map((day) => (
              <div key={day.date} style={{ borderBottom: '1px solid rgba(148,163,184,0.10)', paddingBottom: 10 }}>
                <div className="flex items-baseline gap-2" style={{ marginBottom: 5 }}>
                  <span className="numeric font-bold" style={{ fontSize: 18, color: 'var(--plan)' }}>
                    {day.date}
                  </span>
                  {day.isToday && (
                    <span
                      className="font-bold uppercase"
                      style={{ fontSize: 10, letterSpacing: '0.07em', color: 'var(--accent)' }}
                    >
                      {t('wall.plan.today')}
                    </span>
                  )}
                </div>
                {/* Captions repeat on EVERY day: a glance at the wall lands on one day, not on the
                    whole tile, so a single header row at the top would leave the lower day unlabelled. */}
                <div
                  className="grid uppercase"
                  style={{
                    gridTemplateColumns: LANE_GRID,
                    gap: 4,
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    color: 'var(--muted-2)',
                  }}
                >
                  <span />
                  <span className="text-center">{t('wall.plan.col_done')}</span>
                  <span className="text-center">{t('wall.plan.col_inprogress')}</span>
                  <span className="text-center">{t('wall.plan.col_rest')}</span>
                  <span className="text-center">{t('wall.plan.col_plan')}</span>
                  <span />
                </div>
                <LaneRow label="IQC" lane={day.iqc} />
                <LaneRow label="OQC" lane={day.oqc} />
              </div>
            ))}
          </div>
        ) : (
          <BlockEmptyState />
        )}
      </div>
    </section>
  );
}
