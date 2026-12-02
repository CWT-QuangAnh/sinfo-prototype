import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import ModalShell from '@/components/common/ModalShell';
import { useAuthStore } from '@/store/auth';
import {
  SourceCheck, ToleranceMismatch, fetchIqcLotSourceCheck, usePruneLotSource, useReingestLot, useSyncMaster,
} from '@/api/iqc/maintenance';

const win = (min: number | null, max: number | null) => (min == null || max == null ? '—' : `${min} ~ ${max}`);
const errText = (e: unknown) => (e instanceof Error ? e.message : null);

/** One dialog at a time; each step knows only what it needs to render and confirm. */
type Step =
  | { kind: 'info'; message: string; afterClose?: () => void }
  | { kind: 'prune'; check: SourceCheck }
  | { kind: 'reingest' }
  | { kind: 'sync'; lotId: number; mismatches: ToleranceMismatch[]; selected: number[] };

/** "Cập nhật lại" (ADMIN / QC_MANAGER / OPERATOR, beside "Xuất Excel"): checks the lot's source file only when pressed, then
 *  walks the user through what applies — delete the phiếu if its file is gone, otherwise re-ingest it and,
 *  if the re-graded file then disagrees with master, offer to sync master from this phiếu. Every
 *  destructive step goes through a confirmation. */
export default function SourceMaintenancePanel({ lotId }: { lotId: number }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canManage = useAuthStore((s) => s.hasAnyRole(['ADMIN', 'QC_MANAGER', 'OPERATOR']));
  const reingest = useReingestLot(lotId);
  const prune = usePruneLotSource(lotId);
  const sync = useSyncMaster();
  const [step, setStep] = useState<Step | null>(null);
  const [checking, setChecking] = useState(false);

  if (!canManage) return null;
  const k = (s: string) => `iqc.phieu.source.${s}`;
  const info = (message: string, afterClose?: () => void) => setStep({ kind: 'info', message, afterClose });
  // Reset the mutations too, so a failed attempt's error is not shown again on the next run.
  const close = () => {
    const after = step?.kind === 'info' ? step.afterClose : undefined;
    setStep(null); reingest.reset(); prune.reset(); sync.reset();
    after?.();
  };

  const start = async () => {
    setChecking(true);
    try {
      const check = await fetchIqcLotSourceCheck(lotId);
      if (check.sourceFilePath == null) info(t(k('no_path')));
      else if (check.fileStatus === 'UNREACHABLE') info(t(k('unreachable_notice')));
      else if (check.fileStatus === 'MISSING') {
        if (check.attachmentCount > 0) info(t(k('has_attachments'), { n: check.attachmentCount }));
        else setStep({ kind: 'prune', check });
      } else setStep({ kind: 'reingest' });
    } catch (e) {
      info(errText(e) ?? t('common.label.empty'));
    } finally {
      setChecking(false);
    }
  };

  // After re-ingest the lot may carry a new id; navigate there once the flow is finished.
  const goTo = (id: number) => (id !== lotId ? () => navigate(`/iqc/phieu/${id}`, { replace: true }) : undefined);

  const confirmReingest = async () => {
    const { lotId: newId } = await reingest.mutateAsync();
    // Drift is only visible once the lot is graded from its own file, so check AFTER re-ingesting.
    const check = await fetchIqcLotSourceCheck(newId);
    reingest.reset();
    if (check.toleranceMismatches.length === 0) info(t(k('updated')), goTo(newId));
    else setStep({ kind: 'sync', lotId: newId, mismatches: check.toleranceMismatches,
      selected: check.toleranceMismatches.map((m) => m.drawingDimId) });
  };

  const confirmSync = async (s: Extract<Step, { kind: 'sync' }>) => {
    let ok = 0;
    const failed: string[] = [];
    for (const dimId of s.selected) {
      const r = await sync.mutateAsync({ lotId: s.lotId, dimId });
      ok += r.reingested;
      failed.push(...r.failed.map((f) => f.reportNo ?? `#${f.lotId}`));
    }
    sync.reset();
    info(t(k('sync_done'), { ok, failed: failed.length }) + (failed.length ? `: ${failed.join(', ')}` : ''),
      goTo(s.lotId));
  };

  const toggle = (s: Extract<Step, { kind: 'sync' }>, dimId: number) =>
    setStep({ ...s, selected: s.selected.includes(dimId)
      ? s.selected.filter((d) => d !== dimId) : [...s.selected, dimId] });

  return (
    <>
      <button data-testid="iqc-update-btn" className="tab" disabled={checking} onClick={() => void start()}>
        ↻ {t(k('update'))}
      </button>

      {step?.kind === 'info' && (
        <ModalShell onClose={close} labelledBy="iqc-source-info-title" maxWidth={420}
                    id="iqc-source-info-modal" panelClassName="panel p-6">
          <h3 id="iqc-source-info-title" className="text-lg font-bold" style={{ color: 'var(--text)' }}>
            {t(k('update'))}
          </h3>
          <p className="text-sm mt-1.5" style={{ color: 'var(--muted)' }}>{step.message}</p>
          <div className="mt-6 flex justify-end">
            <button type="button" className="btn" id="iqc-source-info-close" onClick={close}>{t(k('close'))}</button>
          </div>
        </ModalShell>
      )}

      {step?.kind === 'prune' && (
        <ConfirmDialog idPrefix="iqc-prune" title={t(k('prune_title'), { n: step.check.lotsInFile.length })}
          body={<span>{t(k('prune_body'))}{' '}
            <span className="numeric">{step.check.lotsInFile.map((l) => l.reportNo ?? `#${l.id}`).join(', ')}</span></span>}
          confirmLabel={t(k('prune'))} cancelLabel={t(k('cancel'))} onCancel={close}
          loading={prune.isPending} error={errText(prune.error)}
          onConfirm={() => void prune.mutateAsync().then(() => navigate('/iqc', { replace: true })).catch(() => {})} />
      )}

      {step?.kind === 'reingest' && (
        <ConfirmDialog idPrefix="iqc-reingest" title={t(k('reingest_title'))} body={t(k('reingest_body'))}
          confirmLabel={t(k('confirm'))} cancelLabel={t(k('cancel'))} onCancel={close}
          loading={reingest.isPending} error={errText(reingest.error)}
          onConfirm={() => void confirmReingest().catch(() => {})} />
      )}

      {step?.kind === 'sync' && (
        <ConfirmDialog idPrefix="iqc-sync" title={t(k('sync_title'))}
          body={<span>{t(k('sync_body'))}
            {step.mismatches.map((m) => (
              <label key={m.drawingDimId} data-testid={`iqc-sync-row-${m.dimensionCode}`}
                     className="flex items-center gap-2 mt-2 numeric">
                <input type="checkbox" checked={step.selected.includes(m.drawingDimId)}
                       onChange={() => toggle(step, m.drawingDimId)} />
                {t(k('sync_row'), { code: m.dimensionCode, from: win(m.masterMin, m.masterMax),
                  to: win(m.fileMin, m.fileMax), n: m.affectedLots })}
              </label>
            ))}</span>}
          confirmLabel={t(k('sync'))} cancelLabel={t(k('skip'))} onCancel={close}
          loading={sync.isPending || step.selected.length === 0} error={errText(sync.error)}
          onConfirm={() => void confirmSync(step).catch(() => {})} />
      )}
    </>
  );
}
