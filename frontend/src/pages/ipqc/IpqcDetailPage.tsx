import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { downloadIpqcLotExcel } from '@/api/ipqc/exportLot';
import { useIpqcLotDetail } from '@/api/ipqc/lots';
import { IpqcItem } from '@/api/ipqc/types';
import AttachmentSection from '@/components/attachments/AttachmentSection';
import IqcShell from '@/pages/iqc/IqcShell';
import './ipqc.css';
import { MACHINES } from './ipqcConfig';
import PhieuHeaderIpqc from './phieu/PhieuHeaderIpqc';
import SheetRows from './phieu/SheetRows';
import SheetPin from './phieu/SheetPin';
import SheetWeld from './phieu/SheetWeld';
import SheetGrind from './phieu/SheetGrind';
import SpcPanelIpqc from './phieu/SpcPanelIpqc';
import { fitReads } from './phieu/sheetUtils';

/**
 * IPQC phiếu detail page.
 * - Loads the lot via useIpqcLotDetail.
 * - Looks up machine config from MACHINES to get layout / form / reads / extra.
 * - Dispatches body rendering to SheetRows / SheetPin / SheetWeld based on machine.layout.
 * - Renders SpcPanelIpqc when a dim row is selected.
 */
export default function IpqcDetailPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const lotId = Number(id);
  const { data: detail, isLoading, isError } = useIpqcLotDetail(lotId);

  const [selectedItem, setSelectedItem] = useState<IpqcItem | null>(null);

  // Return to the originating list with its machine tab + month intact (those live in the /ipqc
  // query string), rather than a fresh /ipqc. `history.state.idx` is React Router's in-app history
  // position; 0 means a deep link with no in-app history, so fall back to /ipqc.
  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate('/ipqc');
  };

  if (isLoading) {
    return (
      <IqcShell screenClass="ipqc-screen" current={String(id ?? 'IPQC')} parent={{ label: 'IPQC', to: '/ipqc' }} onBack={goBack}>
        <div style={{ color: 'var(--muted)' }}>Đang tải…</div>
      </IqcShell>
    );
  }

  if (isError || !detail) {
    return (
      <IqcShell screenClass="ipqc-screen" current={String(id ?? 'IPQC')} parent={{ label: 'IPQC', to: '/ipqc' }} onBack={goBack}>
        <div style={{ color: 'var(--danger)' }}>Không tìm thấy phiếu IPQC.</div>
      </IqcShell>
    );
  }

  const machine = MACHINES.find((m) => m.id === detail.machine);
  if (!machine) {
    return (
      <IqcShell screenClass="ipqc-screen"
        current={String(id ?? 'IPQC')}
        parent={{ label: 'IPQC', to: '/ipqc' }}
        onBack={goBack}
      >
        <div style={{ color: 'var(--danger)' }}>
          Cấu hình máy không xác định: {detail.machine}
        </div>
      </IqcShell>
    );
  }

  // Widen the table to the widest item so JAM (10-sample) / COIL (up to 14) rows aren't truncated.
  const reads = fitReads(machine.reads, detail.items);

  function handleSelectDim(item: IpqcItem) {
    // SPC is only valid for dimensional items; the backend /spc endpoint throws (→ 500) for
    // 'check' items. Guard here so a non-dim row in any sheet layout can never open the panel,
    // even if a future lot mixes check + dim items in a var-layout sheet.
    if (item.type !== 'dim') return;
    setSelectedItem((prev) => (prev?.id === item.id ? null : item));
  }

  const crumbLabel = `${machine.name} · ${detail.sku}`;

  return (
    <IqcShell screenClass="ipqc-screen"
      current={crumbLabel}
      parent={{ label: 'IPQC', to: '/ipqc' }}
      onBack={goBack}
      backLabel="Danh sách đo"
      backTitle="Quay lại danh sách đo"
    >
      {/* Đối sách (countermeasure) attachments — placed ABOVE the measurement data, as on IQC/OQC,
          shown for every lot regardless of verdict (OK / Sát NG / NG). */}
      <div className="mb-6">
        <AttachmentSection
          ownerType="ipqc"
          recordId={lotId}
          title={t('common.attachments.doisach')}
        />
      </div>

      {/* Phiếu card */}
      <div className="panel p-5 mb-6" id="phieu-card">
        <PhieuHeaderIpqc detail={detail} machine={machine} />

        <div className="flex mb-4">
          <button
            className="tab ml-auto"
            onClick={() => void downloadIpqcLotExcel(lotId)}
            title={t('ipqc.phieu.export_excel')}
          >
            ⬇ {t('ipqc.phieu.export_excel')}
          </button>
        </div>

        {machine.layout === 'rows' && (
          <SheetRows
            items={detail.items}
            reads={reads}
            selectedOrdinal={selectedItem?.ordinal ?? null}
            onSelectDim={handleSelectDim}
          />
        )}

        {machine.layout === 'pin' && (
          <SheetPin
            items={detail.items}
            reads={reads}
            selectedOrdinal={selectedItem?.ordinal ?? null}
            onSelectDim={handleSelectDim}
          />
        )}

        {machine.layout === 'weld' && (
          <SheetWeld
            items={detail.items}
            reads={reads}
            selectedOrdinal={selectedItem?.ordinal ?? null}
            onSelectDim={handleSelectDim}
          />
        )}

        {machine.layout === 'grind' && (
          <SheetGrind
            items={detail.items}
            selectedOrdinal={selectedItem?.ordinal ?? null}
            onSelectDim={handleSelectDim}
            extra={detail.extra}
          />
        )}
      </div>

      {/* SPC panel — only visible when a dim row is selected */}
      {selectedItem && machine.cls === 'var' && (
        <SpcPanelIpqc
          lotId={lotId}
          item={selectedItem}
          detail={{
            machine: detail.machine,
            sku: detail.sku,
            inspectionDate: detail.inspectionDate,
            shift: detail.shift,
          }}
        />
      )}
    </IqcShell>
  );
}
