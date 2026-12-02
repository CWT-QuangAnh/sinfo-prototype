import { useTranslation } from 'react-i18next';
import type { ComparisonOp } from '@/api/settings/operator';
import { operatorCaption } from '@/api/settings/operator';

/**
 * Wall gauge "Mục tiêu …" caption — muted label with the figure in white+bold (per mockup).
 *
 * The operator (≥ / ≤ / > / <) comes from settings and is injected as {{op}} into the i18n string;
 * EQ yields an empty prefix so no sign is shown. We interpolate a token for the value and split on
 * it, so only the figure (value + unit, e.g. "%") is highlighted — locale-agnostic.
 */
const TOKEN = '__VAL__'; // placeholder for the value; never appears in a localized prefix

export default function TargetCaption({
  i18nKey,
  value,
  operator = 'EQ',
}: {
  i18nKey: string;
  value: number;
  operator?: ComparisonOp;
}) {
  const { t } = useTranslation();
  const [prefix, suffix = ''] = t(i18nKey, { value: TOKEN, op: operatorCaption(operator) }).split(TOKEN);
  return (
    <>
      <span className="wall-target-label">{prefix}</span>
      <span className="numeric font-bold" style={{ color: 'var(--target)' }}>
        {value}
        {suffix}
      </span>
    </>
  );
}
