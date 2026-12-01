import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useIpqcDisplay, useUpdateIpqcDisplay } from '@/api/settings/settings';
import SectionSave from './SectionSave';
import { useAuthStore } from '@/store/auth';
import ReadOnlyBanner from './ReadOnlyBanner';

export default function IpqcDisplaySection() {
  const { t } = useTranslation();
  const { data } = useIpqcDisplay();
  const update = useUpdateIpqcDisplay();
  const canEdit = useAuthStore((s) => s.can('settings.ipqc.edit'));
  const [showNg, setShowNg] = useState(true);

  useEffect(() => {
    if (data) setShowNg(data.showNg);
  }, [data]);

  const onSave = () => {
    if (!data) return Promise.reject(new Error('not-loaded'));
    return update.mutateAsync({ showNg });
  };

  return (
    <section id="ipqc-display" className="panel p-6">
      <div className="section-title">{t('settings.ipqcDisplay.section')}</div>
      <div className="help" style={{ marginBottom: 16 }}>{t('settings.ipqcDisplay.help')}</div>
      {!canEdit && <ReadOnlyBanner />}

      <label className="row" style={{ cursor: canEdit ? 'pointer' : 'default' }}>
        <div>
          <div className="label">{t('settings.ipqcDisplay.showNg')}</div>
          <div className="help">{t('settings.ipqcDisplay.showNgHelp')}</div>
        </div>
        <input
          type="checkbox"
          data-testid="ipqc-show-ng"
          checked={showNg}
          disabled={!canEdit}
          onChange={(e) => setShowNg(e.target.checked)}
        />
      </label>

      {canEdit && (
        <SectionSave
          testId="ipqc-display"
          label={t('settings.ipqcDisplay.save')}
          disabled={!data}
          onSave={onSave}
        />
      )}
    </section>
  );
}
