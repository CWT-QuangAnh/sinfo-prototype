import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAlerts, useUpdateAlerts } from '@/api/settings/settings';
import type { AlertConfig, AlertRecipient } from '@/api/settings/types';
import SectionSave from './SectionSave';
import { useAuthStore } from '@/store/auth';
import ReadOnlyBanner from './ReadOnlyBanner';
import ConfirmDialog from '@/components/common/ConfirmDialog';

export default function AlertsSection() {
  const { t } = useTranslation();
  const { data } = useAlerts();
  const update = useUpdateAlerts();
  const canEdit = useAuthStore((s) => s.can('settings.alerts.edit'));
  const [ngEnabled, setNgEnabled] = useState(true);
  const [rows, setRows] = useState<AlertRecipient[]>([]);
  // Index of the row pending a delete confirmation (mockup logout-modal style), or null when closed.
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);

  useEffect(() => {
    if (data) {
      setNgEnabled(data.ngMailEnabled);
      setRows(data.recipients);
    }
  }, [data]);

  const updateRow = (idx: number, patch: Partial<AlertRecipient>) =>
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  const removeRow = (idx: number) => setRows((prev) => prev.filter((_, i) => i !== idx));
  const confirmDelete = () => {
    if (pendingDelete !== null) removeRow(pendingDelete);
    setPendingDelete(null);
  };
  const addRow = () =>
    setRows((prev) => [...prev, { id: null, fullName: '', email: '', department: '', receiveNgMail: true }]);

  const onSave = () => {
    const body: AlertConfig = { ngMailEnabled: ngEnabled, recipients: rows };
    return update.mutateAsync(body);
  };

  return (
    <section id="alerts" className="panel p-6">
      <div className="section-title">{t('settings.alerts.section')}</div>
      {!canEdit && <ReadOnlyBanner />}

      {/* Master toggle: gửi mail khi có NG */}
      <div
        className="row"
        style={{
          background: 'rgba(239,68,68,0.04)',
          borderRadius: 10,
          padding: '14px 16px',
          border: '1px solid rgba(239,68,68,0.2)',
        }}
      >
        <div>
          <div className="label" style={{ color: 'var(--danger)' }}>
            ▲ {t('settings.alerts.master.label')}
          </div>
          <div className="help">{t('settings.alerts.master.help')}</div>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            id="ng-mail-master"
            checked={ngEnabled}
            onChange={(e) => setNgEnabled(e.target.checked)}
            disabled={!canEdit}
          />
          <span className="track" />
        </label>
      </div>

      {/* Personnel list */}
      <div className="mt-6 pt-5" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="label">{t('settings.alerts.list.label')}</div>
            <div className="help">{t('settings.alerts.list.help')}</div>
          </div>
          <button className="btn btn-ghost" id="add-staff" onClick={addRow} disabled={!canEdit}>
            {t('settings.alerts.addStaff')}
          </button>
        </div>
        <table className="w-full text-sm" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
          <thead>
            <tr
              style={{
                color: 'var(--muted)',
                borderBottom: '1px solid var(--border)',
                fontSize: 10.5,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
              }}
            >
              <th className="text-left py-2 font-semibold">{t('settings.alerts.col.name')}</th>
              <th className="text-left font-semibold">{t('settings.alerts.col.email')}</th>
              <th className="text-left font-semibold">{t('settings.alerts.col.department')}</th>
              <th className="text-center font-semibold" style={{ width: 110 }}>
                {t('settings.alerts.col.receiveNg')}
              </th>
              <th className="text-right font-semibold" style={{ width: 60 }} />
            </tr>
          </thead>
          <tbody id="staff-tbody">
            {rows.map((r, idx) => (
              <tr key={r.id ?? `new-${idx}`} style={{ borderBottom: '1px solid rgba(148,163,184,0.06)' }}>
                {r.id === null ? (
                  <>
                    <td className="py-2">
                      <input
                        className="input"
                        placeholder={t('settings.alerts.placeholder.name')}
                        value={r.fullName}
                        onChange={(e) => updateRow(idx, { fullName: e.target.value })}
                        disabled={!canEdit}
                      />
                    </td>
                    <td>
                      <input
                        className="input numeric"
                        placeholder={t('settings.alerts.placeholder.email')}
                        value={r.email}
                        onChange={(e) => updateRow(idx, { email: e.target.value })}
                        disabled={!canEdit}
                      />
                    </td>
                    <td>
                      <input
                        className="input"
                        placeholder={t('settings.alerts.placeholder.department')}
                        value={r.department}
                        onChange={(e) => updateRow(idx, { department: e.target.value })}
                        disabled={!canEdit}
                      />
                    </td>
                  </>
                ) : (
                  <>
                    <td className="py-2 font-semibold">{r.fullName}</td>
                    <td className="numeric" style={{ color: 'var(--muted)' }}>{r.email}</td>
                    <td>{r.department}</td>
                  </>
                )}
                <td className="text-center">
                  <label className="switch" style={{ opacity: ngEnabled ? 1 : 0.4 }}>
                    <input
                      type="checkbox"
                      checked={r.receiveNgMail}
                      disabled={!ngEnabled || !canEdit}
                      onChange={(e) => updateRow(idx, { receiveNgMail: e.target.checked })}
                    />
                    <span className="track" />
                  </label>
                </td>
                <td className="text-right">
                  <button
                    className="btn-link"
                    style={{ color: 'var(--danger)', fontSize: 12 }}
                    onClick={() => setPendingDelete(idx)}
                    disabled={!canEdit}
                  >
                    {t('settings.alerts.delete')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canEdit && (
        <SectionSave testId="alerts" label={t('settings.alerts.save')} disabled={!data} onSave={onSave} />
      )}

      {/* Delete-recipient confirm — same style as the logout modal (mockup parity request) */}
      {pendingDelete !== null && (
        <ConfirmDialog
          idPrefix="del-staff"
          title={t('settings.alerts.deleteModal.title')}
          body={t('settings.alerts.deleteModal.body', {
            name: rows[pendingDelete]?.fullName || t('settings.alerts.deleteModal.thisPerson'),
          })}
          cancelLabel={t('settings.alerts.deleteModal.cancel')}
          confirmLabel={t('settings.alerts.deleteModal.confirm')}
          onCancel={() => setPendingDelete(null)}
          onConfirm={confirmDelete}
        />
      )}
    </section>
  );
}
