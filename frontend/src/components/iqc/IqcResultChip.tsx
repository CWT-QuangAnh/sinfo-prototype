import { useTranslation } from 'react-i18next';
import IqcStatusChip from './IqcStatusChip';

/**
 * Headline verdict pill for a lot, derived from its per-dimension verdicts — NOT the Excel "Đánh giá
 * cuối cùng" checkbox. Rule: any dimension NG → the lot reads NG; otherwise OK. A △ (WARN / Sát NG)
 * dimension is not NG, so a warn-only lot reads OK. When no dimension was measured we show the honest
 * PENDING chip (never an implied OK). Mirrors IqcStatusChip's `.chip` styling.
 */
const VARIANT = { ok: 'chip-green', ng: 'chip-red' } as const;

type Props = {
  okCount: number;
  ngCount: number;
  warnCount: number;
};

export default function IqcResultChip({ okCount, ngCount, warnCount }: Props) {
  const { t } = useTranslation();
  if (okCount + ngCount + warnCount === 0) return <IqcStatusChip status="PENDING" />;
  const key = ngCount > 0 ? 'ng' : 'ok';
  return <span className={`chip ${VARIANT[key]}`}>{t(`iqc.result.${key}`)}</span>;
}
