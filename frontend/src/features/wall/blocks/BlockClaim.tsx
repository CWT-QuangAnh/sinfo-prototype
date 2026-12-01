import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import BlockFrame from './BlockFrame';
import BlockEmptyState from './BlockEmptyState';
import { StatusChip, Tone } from './primitives';

export interface ClaimRow {
  cat: 'CLAIM' | 'TT' | 'HT';
  label: string;
  /** Split so the caption label stays muted while the value renders white+bold (mockup wall-v2). */
  target: { label: string; value: string };
  count: number;
  status: { tone: Tone; text: string } | null;
}

export interface ClaimData {
  rows: ClaimRow[];
  activeCustomers: { name: string; type: 'HT' | 'TT' | 'CL'; count: number }[];
}

/** Card accent (border/background) — a fixed identity per category, so the three cards stay
 *  distinguishable at kiosk distance whatever this year's numbers are. */
const ROW_TONE: Record<ClaimRow['cat'], Tone> = { CLAIM: 'red', TT: 'yellow', HT: 'cyan' };

/**
 * The count and its "vụ" unit are coloured by the row's STATUS vs. its target (đạt → green,
 * tới hạn → yellow, vượt → red) — the same tone the ĐẠT/VƯỢT chip carries, so a glance at the
 * number alone tells you whether the year is on target. A category with no target has no status:
 * it falls back to the card's identity tone rather than claiming a pass/fail it cannot judge.
 */
const countTone = (r: ClaimRow): Tone =>
  // HTĐT (COOPERATION) has no pass/fail target on the wall — its count is always the
  // "on-track" green, not a status- or identity-derived tone.
  r.cat === 'HT' ? 'green' : r.status?.tone ?? ROW_TONE[r.cat];

/** CSS var per tone — the mockup colours the "vụ" unit to match each card's accent. */
const TONE_VAR: Record<Tone, string> = {
  red: '--danger', yellow: '--warn', green: '--success', cyan: '--accent',
  pending: '--pending', plan: '--plan', gray: '--muted',
};

export default function BlockClaim({ data, gridArea }: { data: ClaimData | null; gridArea: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <BlockFrame
      num={1}
      title={t('wall.block.claim')}
      gridArea={gridArea}
      state="ready"
      arrow="↗"
      onActivate={() => navigate('/claim')}
    >
      {data ? (
        <div className="flex flex-col gap-1.5 mb-2 flex-1">

          {data.rows.map((r) => (
            <div
              key={r.cat}
              className={`stat-card stat-card-${ROW_TONE[r.cat]} drill-target flex items-center justify-between flex-1`}
              style={{ padding: '8px 14px' }}
              onClick={(e) => {
                e.stopPropagation();
                navigate('/claim?cat=' + r.cat);
              }}
            >
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="text-[19px] uppercase font-bold tracking-wide truncate"
                    style={{ color: 'var(--text)' }}
                    title={r.label}
                  >
                    {r.label}
                  </span>
                  {/* HTĐT has no target on the wall → no đạt/vượt evaluation chip. */}
                  {r.cat !== 'HT' && r.status && <StatusChip tone={r.status.tone}>{r.status.text}</StatusChip>}
                </div>
                {/* HTĐT hides the "Mục tiêu" line on the wall (the backend target setting is kept
                    — it just isn't judged/shown here). */}
                {r.cat !== 'HT' && (
                  <div className="text-[19px] truncate">
                    <span className="wall-target-label">{r.target.label}</span>{' '}
                    <span className="numeric font-bold" style={{ color: 'var(--target)' }}>
                      {r.target.value}
                    </span>
                  </div>
                )}
              </div>
              {/* shrink-0 so a longer count (e.g. 3-digit "150 vụ") stays intact and the label
                  ellipsizes instead — a big count must never be clipped or push the tile out of shape. */}
              <div className="flex items-baseline gap-1 shrink-0 pl-2">
                <span
                  className={`glow-${countTone(r)} numeric font-bold leading-none`}
                  style={{ fontSize: '58px' }}
                >
                  {r.count}
                </span>
                <span
                  className="text-[14px] font-semibold uppercase"
                  style={{ color: `var(${TONE_VAR[countTone(r)]})`, opacity: 0.85 }}
                >
                  {t('wall.claim.unit')}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <BlockEmptyState />
      )}
    </BlockFrame>
  );
}
