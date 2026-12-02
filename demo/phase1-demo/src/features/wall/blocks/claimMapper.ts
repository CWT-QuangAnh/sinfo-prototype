import type { TFunction } from 'i18next';
import type { ClaimSummary, ClaimCategory, ClaimStatus } from '@/api/claim/types';
import type { Tone } from './primitives';
import type { ClaimData, ClaimRow } from './BlockClaim';
import { operatorCaption } from '@/api/settings/operator';

/** Category → wall card letter (CLAIM stays CLAIM; QUALITY_INFO→TT; COOPERATION→HT). */
const CAT_LETTER: Record<ClaimCategory, ClaimRow['cat']> = {
  CLAIM: 'CLAIM',
  QUALITY_INFO: 'TT',
  COOPERATION: 'HT',
};

/** Active-customer chip letter (CLAIM→CL; QUALITY_INFO→TT; COOPERATION→HT). */
const CUSTOMER_TYPE: Record<ClaimCategory, 'HT' | 'TT' | 'CL'> = {
  CLAIM: 'CL',
  QUALITY_INFO: 'TT',
  COOPERATION: 'HT',
};

/** Status → chip tone (đạt→green, tới hạn→yellow, vượt→red). */
const STATUS_TONE: Record<ClaimStatus, Tone> = {
  DAT: 'green',
  TOI_HAN: 'yellow',
  VUOT: 'red',
};

/** Maps the ClaimSummary DTO to the wall block's display shape (display-ready strings, honest-null). */
export function toClaimData(dto: ClaimSummary, t: TFunction): ClaimData {
  return {
    rows: dto.categories.map((c) => ({
      cat: CAT_LETTER[c.category],
      label: t('wall.claim.label.' + c.category),
      // dto.targetText is intentionally bypassed — the wall string is i18n-driven off targetValue,
      // not the server-formatted text, so vi/ja render consistently. Label + value are split so the
      // value can render white+bold while the label stays muted (mockup wall-v2).
      target: {
        label: t('wall.claim.targetLabel'),
        value:
          c.targetValue != null
            ? operatorCaption(c.operator) + t('wall.claim.targetValue', { value: c.targetValue })
            : '—',
      },
      count: c.yearCount,
      status: c.status
        ? { tone: STATUS_TONE[c.status], text: t('wall.claim.status.' + c.status) }
        : null,
    })),
    // Order preserved — the server pre-sorts active customers.
    activeCustomers: dto.activeCustomers.map((a) => ({
      name: a.name,
      type: CUSTOMER_TYPE[a.category],
      count: a.count,
    })),
  };
}
