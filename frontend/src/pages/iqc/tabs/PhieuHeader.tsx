import { useTranslation } from 'react-i18next';
import { IqcLotDetail } from '@/api/iqc/types';
import PhieuMetaField from '@/components/common/PhieuMetaField';
import { LOT_STATUS_CHIP } from '@/components/common/lotChip';

/** dd.mm.yyyy from ISO YYYY-MM-DD. */
function fmtDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}.${m}.${y}` : iso;
}

export default function PhieuHeader({ lot }: { lot: IqcLotDetail }) {
  const { t } = useTranslation();
  return (
    <section data-testid="iqc-phieu-header">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-4">
        <div>
          <h1
            className="text-2xl font-bold page-title"
            style={{ color: 'var(--accent-2)' }}
          >
            {t('iqc.phieu.title')}
          </h1>
          <div className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            {t('iqc.phieu.report_prefix')}{' '}
            <span className="numeric" style={{ color: 'var(--text)' }}>
              {lot.reportNo ?? lot.lotNo}
            </span>
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs" style={{ color: 'var(--muted)' }}>
            {t('iqc.phieu.verdict_label')}
          </div>
          <div className="mt-1">
            {/* Derived from the per-dimension verdicts (any dimension NG → NG, else OK), NOT the
                Excel "Đánh giá cuối cùng" checkbox. */}
            <span
              className={`chip ${LOT_STATUS_CHIP[lot.status]}`}
              style={{ fontSize: 13, padding: '4px 14px' }}
            >
              {t(`iqc.phieu.verdict.${lot.status}`)}
            </span>
          </div>
        </div>
      </div>

      <section className="panel p-5 mb-5">
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}
        >
          <PhieuMetaField label={t('iqc.phieu.f.ncc')} value={lot.supplierCode} />
          <PhieuMetaField label={t('iqc.phieu.f.drawing')} value={lot.componentCode} color="var(--accent)" />
          <PhieuMetaField label={t('iqc.phieu.f.rev')} value={lot.rev} />
          <PhieuMetaField label={t('iqc.phieu.f.part_name')} value={lot.partName} />
          <PhieuMetaField label={t('iqc.phieu.f.date')} value={fmtDate(lot.inspectionDate)} />
          <PhieuMetaField label={t('iqc.phieu.f.qty')} value={lot.lotQuantity?.toLocaleString('vi-VN') ?? null} />
          <PhieuMetaField label={t('iqc.phieu.f.sample_qty')} value={lot.sampleQuantity} />
          <PhieuMetaField label={t('iqc.phieu.f.aql')} value={lot.aql} />
          <PhieuMetaField label={t('iqc.phieu.f.level')} value={lot.inspectionLevel} />
          <PhieuMetaField label={t('iqc.phieu.f.arrival_date')} value={fmtDate(lot.arrivalReceiveDate)} />
          <PhieuMetaField label={t('iqc.phieu.f.distinction')} value={lot.distinction} />
          <PhieuMetaField label={t('iqc.phieu.f.room_temp')} value={lot.roomTemperature} />
          <PhieuMetaField label={t('iqc.phieu.f.rohs')} value={lot.rohs} />
          <PhieuMetaField
            label={`△ ${t('iqc.result.warn')}`}
            value={lot.warnCount}
            color="var(--warn)"
            labelColor="var(--warn)"
          />
          <PhieuMetaField label={t('iqc.phieu.f.inspector')} value={lot.inspectorName} />
          <PhieuMetaField label={t('iqc.phieu.f.approver')} value={lot.approverName} />
          <PhieuMetaField label={t('iqc.phieu.f.confirmer')} value={lot.confirmerName} />
        </div>

        {lot.lotNos.length > 0 && (
          <div
            className="mt-4 pt-4 flex items-center gap-2 flex-wrap"
            style={{ borderTop: '1px solid var(--border)' }}
          >
            <span className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted-2)' }}>
              {t('iqc.phieu.lot_no')} ▸
            </span>
            {lot.lotNos.map((d, i) => (
              <span key={`${d}-${i}`} className="chip chip-cyan numeric">
                {d}
              </span>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
