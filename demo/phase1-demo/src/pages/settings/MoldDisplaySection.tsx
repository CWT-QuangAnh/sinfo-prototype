import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMoldDisplay, useUpdateMoldDisplay } from '@/api/settings/settings';
import type { MoldTilePriority } from '@/api/settings/types';
import SectionSave from './SectionSave';
import { useAuthStore } from '@/store/auth';
import ReadOnlyBanner from './ReadOnlyBanner';

const OPTIONS: { value: MoldTilePriority; labelKey: string; helpKey: string }[] = [
  { value: 'WARN', labelKey: 'settings.mold.priority.warn', helpKey: 'settings.mold.priority.warnHelp' },
  { value: 'OK', labelKey: 'settings.mold.priority.ok', helpKey: 'settings.mold.priority.okHelp' },
];

export default function MoldDisplaySection() {
  const { t } = useTranslation();
  const { data } = useMoldDisplay();
  const update = useUpdateMoldDisplay();
  const canEdit = useAuthStore((s) => s.can('settings.mold.edit'));
  const [priority, setPriority] = useState<MoldTilePriority | null>(null);
  const [showExpired, setShowExpired] = useState(true);

  useEffect(() => {
    if (data) {
      setPriority(data.tilePriority);
      setShowExpired(data.showExpiredCard);
    }
  }, [data]);

  const onSave = () => {
    if (!priority) return Promise.reject(new Error('not-loaded'));
    return update.mutateAsync({ tilePriority: priority, showExpiredCard: showExpired });
  };

  return (
    <section id="mold-display" className="panel p-6">
      <div className="section-title">{t('settings.mold.section')}</div>
      <div className="help" style={{ marginBottom: 16 }}>{t('settings.mold.help')}</div>
      {!canEdit && <ReadOnlyBanner />}

      {OPTIONS.map((o) => (
        <label key={o.value} className="row" style={{ cursor: canEdit ? 'pointer' : 'default' }}>
          <div>
            <div className="label">{t(o.labelKey)}</div>
            <div className="help">{t(o.helpKey)}</div>
          </div>
          <input
            type="radio"
            name="mold-tile-priority"
            value={o.value}
            data-testid={`mold-priority-${o.value}`}
            checked={priority === o.value}
            disabled={!canEdit}
            onChange={() => setPriority(o.value)}
          />
        </label>
      ))}

      <label className="row" style={{ cursor: canEdit ? 'pointer' : 'default' }}>
        <div>
          <div className="label">{t('settings.mold.expiredCard')}</div>
          <div className="help">{t('settings.mold.expiredCardHelp')}</div>
        </div>
        <input
          type="checkbox"
          data-testid="mold-show-expired"
          checked={showExpired}
          disabled={!canEdit}
          onChange={(e) => setShowExpired(e.target.checked)}
        />
      </label>

      {canEdit && (
        <SectionSave
          testId="mold-display"
          label={t('settings.mold.save')}
          disabled={!priority}
          onSave={onSave}
        />
      )}
    </section>
  );
}
