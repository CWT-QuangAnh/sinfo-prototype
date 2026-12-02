import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useIqcLotDetail } from '@/api/iqc/lots';
import { downloadIqcLotExcel } from '@/api/iqc/exportLot';
import AttachmentSection from '@/components/attachments/AttachmentSection';
import IqcShell from './IqcShell';
import PhieuHeader from './tabs/PhieuHeader';
import SourceMaintenancePanel from './tabs/SourceMaintenancePanel';
import MatrixTab from './tabs/MatrixTab';
import LogTab from './tabs/LogTab';
import { DimensionBlock } from '@/api/iqc/types';

type TabKey = 'matrix' | 'log';

/** dd.mm.yyyy from ISO YYYY-MM-DD (mirrors PhieuHeader's local formatter). */
function fmtDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}.${m}.${y}` : iso;
}

/** The verdict the phiếu actually displays: the per-dimension-derived status (any dimension NG → NG,
 *  else OK), NOT the Excel "Đánh giá cuối cùng" checkbox. Đối sách attaches to near-miss lots
 *  (had Sát NG warnings) that were ultimately judged OK. */
function effectiveVerdictOk(lot: { status: string }): boolean {
  return lot.status === 'OK';
}

export default function IqcDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const lotId = Number(id);
  const { data, isLoading } = useIqcLotDetail(lotId);
  const [tab, setTab] = useState<TabKey>('matrix');

  // Open the SPC screen (overview #spc) pre-targeted at THIS lot + dimension, instead of a modal —
  // the SPC view is a full screen in the mockup. The pane reads these params to preselect.
  const openSpc = (block: DimensionBlock) => {
    const params = new URLSearchParams({ spcLot: String(lotId), spcDim: block.dimensionCode });
    if (data?.componentId != null) params.set('spcComponent', String(data.componentId));
    navigate(`/iqc?${params.toString()}#spc`);
  };

  // Return to wherever the user opened this phiếu from — the checklist/feed tab with its month and
  // filters intact — rather than the default (often empty) "Danh sách lô về" tab. `history.state.idx`
  // is React Router's in-app history position; 0 means we arrived via a deep link with no in-app
  // history, so fall back to /iqc instead of leaving the app.
  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate('/iqc');
  };

  if (isLoading)
    return (
      <IqcShell current="IQC">
        <div style={{ color: 'var(--muted)' }}>{t('common.label.loading')}</div>
      </IqcShell>
    );
  if (!data)
    return (
      <IqcShell current="IQC">
        <div style={{ color: 'var(--muted)' }}>{t('common.label.empty')}</div>
      </IqcShell>
    );

  // Badge reflects the AUTHORITATIVE defect log (G1), not a count derived from per-sample isOk.
  const logCount = data.defects.length;

  // Breadcrumb tail: "{Mã bản vẽ} - {Ngày KT}" (falls back to report/lot no. if the drawing code is
  // missing) rather than the raw lot number, which was often a placeholder like "UNKNOWN".
  const crumb =
    [data.componentCode ?? data.reportNo ?? data.lotNo, fmtDate(data.inspectionDate)]
      .filter(Boolean)
      .join(' - ');

  return (
    <IqcShell
      current={crumb}
      parent={{ label: 'IQC', to: '/iqc' }}
      onBack={goBack}
      backLabel={t('iqc.back_list')}
      backTitle={t('iqc.back_list')}
    >
      <PhieuHeader lot={data} />

      {data.overflowSheetCount > 0 && (
        <div
          className="panel px-4 py-3 mb-5 text-sm"
          style={{
            color: 'var(--warn)',
            borderColor: 'rgba(245,158,11,0.4)',
            background: 'rgba(245,158,11,0.06)',
          }}
        >
          {t('iqc.phieu.incomplete_notice', { n: data.overflowSheetCount })}
        </div>
      )}

      {/* Đối sách (countermeasure) attachments — placed ABOVE the measurement data per request,
          shown only for near-miss lots (had Sát NG warnings) that were ultimately judged OK.
          Wrapper adds vertical spacing so the card is clearly separated from the tab bar below. */}
      {data.warnCount > 0 && effectiveVerdictOk(data) && (
        <div className="mb-6">
          <AttachmentSection
            ownerType="iqc"
            recordId={lotId}
            title={t('common.attachments.doisach')}
          />
        </div>
      )}

      <div className="flex items-center gap-2 mb-5 no-print">
        <button
          onClick={() => setTab('matrix')}
          className={`tab ${tab === 'matrix' ? 'active' : ''}`}
        >
          {t('iqc.phieu.tab.matrix')}
        </button>
        <button onClick={() => setTab('log')} className={`tab ${tab === 'log' ? 'active' : ''}`}>
          {t('iqc.phieu.tab.log')}
          {logCount > 0 && (
            <span className="numeric ml-1" style={{ color: 'var(--warn)' }}>
              ({logCount})
            </span>
          )}
        </button>
        <div className="ml-auto flex gap-2">
          <SourceMaintenancePanel lotId={lotId} />
          <button
            className="tab"
            onClick={() => void downloadIqcLotExcel(lotId)}
            title={t('iqc.phieu.export_excel')}
          >
            ⬇ {t('iqc.phieu.export_excel')}
          </button>
        </div>
      </div>

      {/* Both panes stay mounted so a printed phiếu shows matrix AND log (mockup parity); the
          inactive pane is hidden on-screen via inline display, and @media print forces both open. */}
      <div className="tab-pane" style={{ display: tab === 'matrix' ? undefined : 'none' }}>
        <MatrixTab
          blocks={data.measurementsByDimension}
          lotMode={data.type}
          lotNo={data.lotNo}
          onOpenSpc={openSpc}
        />
      </div>
      <div className="tab-pane" style={{ display: tab === 'log' ? undefined : 'none' }}>
        <LogTab
          defects={data.defects}
          positionCount={data.measurementsByDimension.length}
          blocks={data.measurementsByDimension}
          onOpenSpc={openSpc}
        />
      </div>
    </IqcShell>
  );
}
