import type { TFunction } from 'i18next';
import type { BtclSummary } from '@/api/btcl/types';
import type { BtclData } from './BlockBtcl';

/** Maps the BtclSummary DTO to the wall block's display shape. The category enum is localized into
 *  the `type` column BlockBtcl renders; `ratio` is already a percent (e.g. 20.0) — the gauge expects that. */
export function toBtclData(dto: BtclSummary, t: TFunction): BtclData {
  return {
    ratio: dto.ratio,
    rows: dto.rows.map((r) => ({
      type: t('btcl.category.' + r.category),
      btcl: r.btcl,
      ttcl: r.ttcl,
    })),
    total: { btcl: dto.total.btcl, ttcl: dto.total.ttcl },
  };
}
