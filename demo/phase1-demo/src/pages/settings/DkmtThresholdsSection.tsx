import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDkmtThresholds, useUpdateDkmtThresholds } from '@/api/settings/settings';
import type { DkmtBounds, DkmtThresholdArea, DkmtThresholds } from '@/api/settings/types';
import SectionSave from './SectionSave';
import { useAuthStore } from '@/store/auth';
import ReadOnlyBanner from './ReadOnlyBanner';

type BoundKey = keyof DkmtBounds;
const BOUNDS: BoundKey[] = ['tempMin', 'tempMax', 'humidityMin', 'humidityMax'];

// "" <-> null; numbers round-trip as strings while editing.
const toStr = (n: number | null) => (n == null ? '' : String(n));
const toNum = (s: string): number | null => (s.trim() === '' ? null : Number(s));

export default function DkmtThresholdsSection() {
  const { t } = useTranslation();
  const { data } = useDkmtThresholds();
  const update = useUpdateDkmtThresholds();
  const canEdit = useAuthStore((s) => s.can('settings.dkmt.edit'));
  const [rows, setRows] = useState<DkmtThresholdArea[] | null>(null);

  useEffect(() => {
    if (data) setRows(data.areas);
  }, [data]);

  // Inputs hold raw strings mid-edit; the bounds object is number|null-typed, so the in-progress
  // string is stored behind a cast and coerced back to number|null on save (mapBounds).
  const setCell = (areaId: number, season: 'cold' | 'hot', key: BoundKey, raw: string) =>
    setRows((prev) =>
      prev
        ? prev.map((a) =>
            a.id === areaId
              ? { ...a, [season]: { ...a[season], [key]: raw } as unknown as DkmtBounds }
              : a,
          )
        : prev,
    );

  const cell = (a: DkmtThresholdArea, season: 'cold' | 'hot', key: BoundKey) => (
    <input
      className="input numeric"
      style={{ width: 56, textAlign: 'center', padding: '6px 4px' }}
      value={toStr(a[season][key] as number | null)}
      placeholder="—"
      disabled={!canEdit}
      onChange={(e) => setCell(a.id, season, key, e.target.value)}
    />
  );

  // Inputs may hold strings mid-edit; coerce to number|null on save.
  const mapBounds = (b: DkmtBounds): DkmtBounds => ({
    tempMin: toNum(String(b.tempMin ?? '')),
    tempMax: toNum(String(b.tempMax ?? '')),
    humidityMin: toNum(String(b.humidityMin ?? '')),
    humidityMax: toNum(String(b.humidityMax ?? '')),
  });

  const onSave = () => {
    if (!rows || !data) return Promise.reject(new Error('not-loaded'));
    const body: DkmtThresholds = {
      season: data.season,
      areas: rows.map((a) => ({ ...a, cold: mapBounds(a.cold), hot: mapBounds(a.hot) })),
    };
    return update.mutateAsync(body);
  };

  return (
    <section id="dkmt-thresholds" className="panel p-6">
      <div className="section-title">{t('settings.dkmt.section')}</div>
      <div className="help" style={{ marginBottom: 16 }}>{t('settings.dkmt.help')}</div>
      {!canEdit && <ReadOnlyBanner />}

      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th />
            <th colSpan={4} style={{ color: 'var(--accent)', fontSize: 11, paddingBottom: 6 }}>{t('settings.dkmt.cold')}</th>
            <th style={{ width: 12 }} />
            <th colSpan={4} style={{ color: 'var(--warn)', fontSize: 11, paddingBottom: 6 }}>{t('settings.dkmt.hot')}</th>
          </tr>
          <tr style={{ fontSize: 10, color: 'var(--muted-2)' }}>
            <th />
            <th>{t('settings.dkmt.tmin')}</th><th>{t('settings.dkmt.tmax')}</th><th>{t('settings.dkmt.hmin')}</th><th>{t('settings.dkmt.hmax')}</th>
            <th />
            <th>{t('settings.dkmt.tmin')}</th><th>{t('settings.dkmt.tmax')}</th><th>{t('settings.dkmt.hmin')}</th><th>{t('settings.dkmt.hmax')}</th>
          </tr>
        </thead>
        <tbody>
          {(rows ?? []).map((a) => (
            <tr key={a.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.06)' }}>
              <td style={{ textAlign: 'left', fontSize: 13, padding: '6px 8px', whiteSpace: 'nowrap' }}>
                <span style={{ color: 'var(--muted-2)', fontSize: 10 }}>{a.factory}·{a.floor} </span>{a.name}
              </td>
              {BOUNDS.map((k) => <td key={`c-${k}`} style={{ padding: '4px 4px' }}>{cell(a, 'cold', k)}</td>)}
              <td />
              {BOUNDS.map((k) => <td key={`h-${k}`} style={{ padding: '4px 4px' }}>{cell(a, 'hot', k)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>

      {canEdit && (
        <SectionSave testId="dkmt-thresholds" label={t('settings.dkmt.save')} disabled={!rows} onSave={onSave} />
      )}
    </section>
  );
}
