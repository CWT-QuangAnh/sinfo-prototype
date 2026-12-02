import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import BlockFrame from './BlockFrame';
import BlockEmptyState from './BlockEmptyState';
import { StatusChip } from './primitives';
import { formatCompactPcs } from './formatCompactPcs';

export interface MoldRow {
  code: string;
  supplier: string;
  shot: number;
  remaining: number;
  total: number;
  status: 'OK' | 'CB' | 'HET';
}

export interface MoldData {
  summary: { ok: number; warn: number; expired: number };
  molds: MoldRow[];
}

const STATUS_CHIP_TONE = { OK: 'green', CB: 'yellow', HET: 'red' } as const;
const STATUS_CHIP_TEXT = { OK: 'OK', CB: 'CB', HET: 'HẾT' } as const;

/** Bar width = % USED (consumed) of the mold's life, clamped 0–100, coloured by status.
 *  used = total − remaining; an over-life mold (remaining < 0) clamps to a full 100% bar. */
function usedBarWidth(remaining: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, ((total - remaining) / total) * 100));
}

const BAR_COLOR: Record<MoldRow['status'], string> = {
  OK: 'var(--success)',
  CB: 'var(--warn)',
  HET: 'var(--danger)',
};

/** Status → glow class on the "Còn" number (mirrors mockup glow-green/yellow/red). */
const GLOW_CLASS: Record<MoldRow['status'], string> = {
  OK: 'glow-green',
  CB: 'glow-yellow',
  HET: 'glow-red',
};

/** `showExpiredCard` hides only the "Hết hạn" KPI card (Cài đặt › Hiển thị khuôn) — the mold table
 *  below still lists expired molds, so the wall never silently drops a mold that is past its life. */
export default function BlockMold({
  data,
  gridArea,
  showExpiredCard = true,
}: {
  data: MoldData | null;
  gridArea: string;
  showExpiredCard?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  /** Each KPI card drills into /mold pre-filtered on the bucket it counts (MoldPage reads ?cat=).
   *  stopPropagation: without it the click bubbles to BlockFrame's whole-tile onActivate and lands
   *  on the unfiltered overview, which is the one screen the operator did NOT ask for. */
  const drill = (cat: 'ok' | 'warn' | 'expired') => (e: MouseEvent) => {
    e.stopPropagation();
    navigate(`/mold?cat=${cat}`);
  };
  return (
    <BlockFrame
      num={7}
      title={t('wall.block.mold')}
      gridArea={gridArea}
      state="ready"
      arrow="↗ Xem chi tiết"
      onActivate={() => navigate('/mold')}
    >
      {data ? (
        <>
          {/* summary stat-cards */}
          <div className={`grid ${showExpiredCard ? 'grid-cols-3' : 'grid-cols-2'} gap-2 mb-2`}>
            <div
              className="stat-card stat-card-green drill-target p-2 text-center"
              onClick={drill('ok')}
              title={t('wall.mold.drill')}
            >
              <div
                className="uppercase font-bold tracking-wider"
                style={{ fontSize: '15px', color: 'var(--success)' }}
              >
                {t('wall.mold.ok')}
              </div>
              <div
                className="numeric font-bold glow-green leading-none my-1"
                style={{ fontSize: '52px', whiteSpace: 'nowrap' }}
              >
                {data.summary.ok}
                <span style={{ fontSize: '13px', color: 'var(--muted)', marginLeft: '4px', fontWeight: 500 }}>
                  {t('wall.mold.unit')}
                </span>
              </div>
            </div>
            <div
              className="stat-card stat-card-yellow drill-target p-2 text-center"
              onClick={drill('warn')}
              title={t('wall.mold.drill')}
            >
              <div aria-label={t('wall.mold.warn')}>
                <span className="glow-yellow" style={{ fontSize: 20, lineHeight: 1, fontWeight: 700 }}>
                  △
                </span>
              </div>
              <div
                className="numeric font-bold glow-yellow leading-none my-1"
                style={{ fontSize: '52px', whiteSpace: 'nowrap' }}
              >
                {data.summary.warn}
                <span style={{ fontSize: '13px', color: 'var(--muted)', marginLeft: '4px', fontWeight: 500 }}>
                  {t('wall.mold.unit')}
                </span>
              </div>
            </div>
            {showExpiredCard && (
              <div
                className="stat-card stat-card-red drill-target p-2 text-center"
                onClick={drill('expired')}
                title={t('wall.mold.drill')}
              >
                <div
                  className="uppercase font-bold tracking-wider"
                  style={{ fontSize: '15px', color: 'var(--danger)' }}
                >
                  {t('wall.mold.expired')}
                </div>
                <div
                  className={`numeric font-bold glow-red leading-none my-1${data.summary.expired > 0 ? ' pulse' : ''}`}
                  style={{ fontSize: '52px', whiteSpace: 'nowrap' }}
                >
                  {data.summary.expired}
                  <span style={{ fontSize: '13px', color: 'var(--muted)', marginLeft: '4px', fontWeight: 500 }}>
                    {t('wall.mold.unit')}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Mold table — text-[12.5px]: real mold codes are 12 chars + PCS counts run
              to 8 digits, so 14px overflows the 458px tile. Smaller font + per-column
              right padding keeps MÃ/NCC/SHOT from colliding. */}
          <table className="w-full text-[14px] numeric">
            <thead>
              <tr
                style={{
                  color: 'var(--muted)',
                  borderBottom: '1px solid rgba(148,163,184,0.10)',
                  fontSize: '13px',
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                }}
              >
                <th className="text-left py-2 pr-3 font-semibold">{t('wall.mold.col_code')}</th>
                <th className="text-left pr-3 font-semibold">{t('wall.mold.col_supplier')}</th>
                <th className="text-right pr-3 font-semibold">{t('wall.mold.col_shot')}</th>
                <th className="text-right font-semibold">{t('wall.mold.col_remaining')}</th>
                <th className="text-right font-semibold pr-1">{t('wall.mold.col_status')}</th>
              </tr>
            </thead>
            <tbody>
              {data.molds.map((m) => {
                const isNeg = m.remaining < 0;
                const remainingDisplay = isNeg
                  ? `-${formatCompactPcs(Math.abs(m.remaining))}`
                  : formatCompactPcs(m.remaining);
                return (
                  <tr
                    key={m.code}
                    // No per-row blink on expired molds (the HẾT chip + red ▼ value already
                    // flag them). Faint row separator mirrors the mockup so rows stay distinct.
                    style={{ borderBottom: '1px solid rgba(148,163,184,0.04)' }}
                  >
                    <td className="py-1.5 pr-3" style={{ color: 'var(--text)', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                      {m.code}
                    </td>
                    {/* nowrap + ellipsis: a longer supplier name ellipsizes (title keeps it readable
                        on hover) instead of wrapping to a 2nd line and knocking the table out of shape. */}
                    <td
                      className="py-1.5 pr-3"
                      style={{ color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 110 }}
                      title={m.supplier}
                    >
                      {m.supplier}
                    </td>
                    <td className="py-1.5 pr-3 text-right" style={{ color: 'var(--text)' }}>
                      {formatCompactPcs(m.shot)}
                    </td>
                    <td className="py-1.5 text-right pr-1" style={{ color: 'var(--text)' }}>
                      {/* mockup: a fixed 34px usage track INLINE with the number; an expired mold's
                          empty track keeps a red inset border so "fully consumed" stays visible. */}
                      <div className="flex items-center justify-end gap-1.5">
                        <div
                          style={{
                            width: '34px',
                            height: '4px',
                            borderRadius: '2px',
                            background: 'rgba(148,163,184,0.16)',
                            overflow: 'hidden',
                            ...(m.status === 'HET'
                              ? { boxShadow: 'inset 0 0 0 1px var(--danger)' }
                              : {}),
                          }}
                        >
                          <div
                            style={{
                              height: '100%',
                              width: `${usedBarWidth(m.remaining, m.total)}%`,
                              background: BAR_COLOR[m.status],
                            }}
                          />
                        </div>
                        <span
                          className={GLOW_CLASS[m.status]}
                          style={{ minWidth: '52px', display: 'inline-block', textAlign: 'right' }}
                        >
                          {remainingDisplay}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 text-right pr-1">
                      <StatusChip tone={STATUS_CHIP_TONE[m.status]}>
                        {STATUS_CHIP_TEXT[m.status]}
                      </StatusChip>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      ) : (
        <BlockEmptyState />
      )}
    </BlockFrame>
  );
}
