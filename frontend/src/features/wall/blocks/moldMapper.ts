import type { MoldSummary, MoldStatus } from '@/api/mold/types';
import type { MoldTilePriority } from '@/api/settings/types';
import type { MoldData, MoldRow } from './BlockMold';

/** Lifecycle status → wall tile status letter (OK→OK, WARN→CB warning, EXPIRED→HET expired).
 *  UNTRACKED never reaches the tile — it has a null ratio and is excluded from the molds[] list. */
const STATUS_LETTER: Record<MoldStatus, MoldRow['status']> = {
  OK: 'OK',
  WARN: 'CB',
  EXPIRED: 'HET',
  UNTRACKED: 'OK', // defensive default; UNTRACKED is filtered out below and never mapped in practice
};

/** How many molds the tile lists (the wall block shows a compact preview, not all 110). */
const TILE_ROWS = 6;

/** Row order on the tile, chosen in Cài đặt › Hiển thị khuôn.
 *
 *  WARN (default): a △ mold is the one still worth acting on (schedule the swap before it dies);
 *  an expired mold is already past that point, and an OK mold needs nothing.
 *
 *  OK: for a line that wants the healthy fleet on the wall instead of the alarm list.
 *
 *  UNTRACKED is filtered out before either rank is ever consulted. */
const STATUS_RANK: Record<MoldTilePriority, Record<MoldStatus, number>> = {
  WARN: { WARN: 0, EXPIRED: 1, OK: 2, UNTRACKED: 3 },
  OK: { OK: 0, WARN: 1, EXPIRED: 2, UNTRACKED: 3 },
};

/** Maps the MoldSummary DTO to the existing BlockMold display shape. The summary buckets already
 *  exclude UNTRACKED (server-side, honest-data decision), so {ok,warn,expired} pass straight through.
 *  'shot' carries the PCS value (K = SHOTS × CAV); 'remaining' = targetShots − currentShots (can be
 *  negative for over-100% molds → BlockMold renders the ▼ prefix).
 *  `priority` picks which status bucket leads; it defaults to WARN, the pre-V78 behaviour. */
export function toMoldData(dto: MoldSummary, priority: MoldTilePriority = 'WARN'): MoldData {
  const rank = STATUS_RANK[priority];
  return {
    summary: { ok: dto.totalActive, warn: dto.totalWarning, expired: dto.totalExpired },
    molds: dto.molds
      .filter((m) => m.status !== 'UNTRACKED')
      // Order by the selected bucket rank, then usage ratio DESC inside each bucket so the
      // most-worn mold of the bucket leads. The tile only shows TILE_ROWS of ~100 molds, so the
      // sort decides what the operator sees at all — a plain ratio sort buried every △ mold behind
      // the expired ones. filter() already returned a fresh array, so sorting does not mutate the DTO.
      .sort((a, b) => rank[a.status] - rank[b.status] || (b.percent ?? 0) - (a.percent ?? 0))
      .slice(0, TILE_ROWS)
      .map((m) => ({
        code: m.moldCode,
        supplier: m.supplierCode ?? m.supplier ?? '',
        shot: m.currentShots ?? 0,
        remaining: (m.targetShots ?? 0) - (m.currentShots ?? 0),
        total: m.targetShots ?? 0,
        status: STATUS_LETTER[m.status],
      })),
  };
}
