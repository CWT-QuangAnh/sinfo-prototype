import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useOqcLotDetail } from '@/api/oqc/lots';
import IqcShell from '../iqc/IqcShell';
import OqcPhieuHeader from './OqcPhieuHeader';
import OqcInspectionSheet from './OqcInspectionSheet';
import AttachmentSection from '@/components/attachments/AttachmentSection';
import { downloadOqcLotExcel } from '@/api/oqc/exportLot';

export default function OqcDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const lotId = Number(id);
  const { data, isLoading } = useOqcLotDetail(lotId);

  if (isLoading)
    return (
      <IqcShell current="OQC">
        <div style={{ color: 'var(--muted)' }}>{t('common.label.loading')}</div>
      </IqcShell>
    );
  if (!data)
    return (
      <IqcShell current="OQC">
        <div style={{ color: 'var(--muted)' }}>{t('common.label.empty')}</div>
      </IqcShell>
    );

  // Back/breadcrumb target /oqc is the "Danh sách đo" lots list (Task F7) — a real route in this slice.
  return (
    <IqcShell
      current={data.lotNo}
      parent={{ label: t('oqc.title'), to: '/oqc' }}
      backTo="/oqc"
      backLabel={t('oqc.back_list')}
      backTitle={t('oqc.back_list')}
    >
      <OqcPhieuHeader lot={data} />
      <div className="flex mb-4">
        <button
          className="tab ml-auto"
          onClick={() => void downloadOqcLotExcel(lotId)}
          title={t('oqc.phieu.export_excel')}
        >
          ⬇ {t('oqc.phieu.export_excel')}
        </button>
      </div>
      {/* Đối sách (countermeasure) attachments — placed ABOVE the measurement data per request,
          shown only for near-miss lots (had Sát NG warnings) that were ultimately judged OK.
          Wrapper adds vertical spacing so the card is clearly separated from the sheet below. */}
      {data.warnCount > 0 && data.status === 'OK' && (
        <div className="mb-6">
          <AttachmentSection
            ownerType="oqc"
            recordId={lotId}
            title={t('common.attachments.doisach')}
          />
        </div>
      )}
      <OqcInspectionSheet
        items={data.inspectionItems}
        componentId={data.componentId}
        lotId={lotId}
      />
    </IqcShell>
  );
}
