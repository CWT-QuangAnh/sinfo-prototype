import { useTranslation } from 'react-i18next';
import { OqcLotDetail } from '@/api/oqc/types';
import PhieuMetaField from '@/components/common/PhieuMetaField';
import { LOT_STATUS_CHIP } from '@/components/common/lotChip';

/** dd/mm/yyyy from ISO YYYY-MM-DD (OQC mockup uses slashes). */
function fmtDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

export default function OqcPhieuHeader({ lot }: { lot: OqcLotDetail }) {
  const { t } = useTranslation();
  return (
    <section data-testid="oqc-phieu-header">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-4">
        <h1 className="text-2xl font-bold page-title" style={{ color: 'var(--accent-2)' }}>
          {t('oqc.phieu.title')}
        </h1>
        <div className="text-right">
          <div className="text-xs" style={{ color: 'var(--muted)' }}>
            {t('oqc.phieu.verdict_label')}
          </div>
          <div className="mt-1">
            <span
              className={`chip ${LOT_STATUS_CHIP[lot.status]}`}
              style={{ fontSize: 13, padding: '4px 14px' }}
            >
              {t(`oqc.phieu.verdict.${lot.status}`)}
            </span>
          </div>
        </div>
      </div>

      <section className="panel p-5 mb-5">
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}
        >
          {/* Model deep-links back to the lots list, pre-filtered by this model (registry-first value,
              so it matches the list's Model dropdown + backend filter). */}
          <PhieuMetaField
            label={t('oqc.phieu.f.model')}
            value={lot.modelNo}
            color="var(--accent)"
            to={lot.modelNo ? `/oqc?model=${encodeURIComponent(lot.modelNo)}#list` : undefined}
          />
          {/* "Mã linh kiện" = registry component_code; "Mã linh kiện KH" = registry customer_part_code
              (both sourced from oqc_products, matched by the lot's part_no). */}
          <PhieuMetaField label={t('oqc.phieu.f.part_no')} value={lot.componentCode} />
          <PhieuMetaField label={t('oqc.phieu.f.customer_part_no')} value={lot.customerPartNo} color="var(--accent)" />
          <PhieuMetaField label={t('oqc.phieu.f.part_name')} value={lot.partName} />
          <PhieuMetaField label={t('oqc.phieu.f.customer')} value={lot.customerCode} />
          <PhieuMetaField label={t('oqc.phieu.f.lot_no')} value={lot.lotNo} />
          <PhieuMetaField label={t('oqc.phieu.f.date')} value={fmtDate(lot.inspectionDate)} />
          <PhieuMetaField label={t('oqc.phieu.f.qty')} value={lot.quantityTotal?.toLocaleString('en-US') ?? null} />
          <PhieuMetaField label={t('oqc.phieu.f.inspector')} value={lot.inspectorName} />
          <PhieuMetaField label={t('oqc.phieu.f.approver')} value={lot.approverName} />
          {/* "△ Sát NG" = count of items the inspector flagged △ (near-NG). Triangle glyph + warn
              color on both label and value, always shown (parity with the IQC phiếu header). */}
          <PhieuMetaField
            label={`△ ${t('oqc.result.warn')}`}
            value={lot.warnCount}
            color="var(--warn)"
            labelColor="var(--warn)"
          />
        </div>
      </section>
    </section>
  );
}
