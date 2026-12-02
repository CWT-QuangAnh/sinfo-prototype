import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePhThresholds, useUpdatePhThresholds } from '@/api/settings/settings';
import type { PhThresholds } from '@/api/settings/types';
import SectionSave from './SectionSave';
import { useAuthStore } from '@/store/auth';
import ReadOnlyBanner from './ReadOnlyBanner';

type Field = keyof PhThresholds;

/** Inputs hold raw strings mid-edit; they are coerced back to numbers on save. */
type Draft = Record<Field, string>;

const toDraft = (t: PhThresholds): Draft => ({
  stpMin: String(t.stpMin),
  stpMax: String(t.stpMax),
  wwtpMin: String(t.wwtpMin),
  wwtpMax: String(t.wwtpMax),
});

export default function PhThresholdsSection() {
  const { t } = useTranslation();
  const { data } = usePhThresholds();
  const update = useUpdatePhThresholds();
  const canEdit = useAuthStore((s) => s.can('settings.ph.edit'));
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    if (data) setDraft(toDraft(data));
  }, [data]);

  const set = (key: Field, raw: string) =>
    setDraft((prev) => (prev ? { ...prev, [key]: raw } : prev));

  // A pH outside 0–14 is not a pH, and an inverted range would paint every reading red on the
  // wall. Block the save here so the admin sees why, rather than a bare 422 toast.
  const error = ((): string | null => {
    if (!draft) return null;
    const n = (k: Field) => Number(draft[k]);
    for (const k of ['stpMin', 'stpMax', 'wwtpMin', 'wwtpMax'] as Field[]) {
      if (draft[k].trim() === '' || Number.isNaN(n(k)) || n(k) < 0 || n(k) > 14) {
        return t('settings.ph.error.scale');
      }
    }
    if (n('stpMin') > n('stpMax') || n('wwtpMin') > n('wwtpMax')) return t('settings.ph.error.range');
    return null;
  })();

  const field = (key: Field) => (
    <input
      className="input numeric"
      style={{ width: 80, textAlign: 'center' }}
      value={draft?.[key] ?? ''}
      disabled={!canEdit}
      data-testid={`ph-${key}`}
      onChange={(e) => set(key, e.target.value)}
    />
  );

  const onSave = () => {
    if (!draft || error) return Promise.reject(new Error('invalid'));
    const body: PhThresholds = {
      stpMin: Number(draft.stpMin),
      stpMax: Number(draft.stpMax),
      wwtpMin: Number(draft.wwtpMin),
      wwtpMax: Number(draft.wwtpMax),
    };
    return update.mutateAsync(body);
  };

  const row = (labelKey: string, min: Field, max: Field) => (
    <div className="row">
      <div>
        <div className="label">{t(labelKey)}</div>
      </div>
      <div className="flex items-center gap-2">
        {field(min)}
        <span style={{ color: 'var(--muted)' }}>–</span>
        {field(max)}
        <span style={{ color: 'var(--muted)', fontSize: 12 }}>pH</span>
      </div>
    </div>
  );

  return (
    <section id="ph-thresholds" className="panel p-6">
      <div className="section-title">{t('settings.ph.section')}</div>
      <div className="help" style={{ marginBottom: 16 }}>{t('settings.ph.help')}</div>
      {!canEdit && <ReadOnlyBanner />}

      {row('settings.ph.stp', 'stpMin', 'stpMax')}
      {row('settings.ph.wwtp', 'wwtpMin', 'wwtpMax')}

      {error && (
        <div className="help" style={{ marginTop: 12, color: 'var(--danger)' }}>{error}</div>
      )}

      {canEdit && (
        <SectionSave
          testId="ph-thresholds"
          label={t('settings.ph.save')}
          disabled={!draft || !!error}
          onSave={onSave}
        />
      )}
    </section>
  );
}
