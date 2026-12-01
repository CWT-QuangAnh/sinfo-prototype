import { useTranslation } from 'react-i18next';
import { IpqcLotDetail } from '@/api/ipqc/types';
import { MachineConfig } from '../ipqcConfig';

interface Props {
  detail: IpqcLotDetail;
  machine: MachineConfig;
}

/** Format an ISO date string (yyyy-mm-dd) → dd/mm/yyyy */
function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

const GRIND_EXTRA_FIELDS = ['lotNo', 'supplier', 'grindTime', 'runTime', 'pressure1', 'pressure2', 'speed', 'drawingVer'];
const GRIND_LABEL: Record<string, string> = {
  lotNo: 'lot', supplier: 'supplier', grindTime: 'grind_time', runTime: 'run_time',
  pressure1: 'pressure1', pressure2: 'pressure2', speed: 'speed', drawingVer: 'drawing_ver',
};

/**
 * Phiếu header — title + mã quản lý + verdict chip + sheet-head grid.
 * Matches the mockup `headBlock()` output 1:1.
 */
export default function PhieuHeaderIpqc({ detail, machine }: Props) {
  const { t } = useTranslation();
  const isOk = detail.verdict === 'OK';

  return (
    <>
      <div className="flex items-start justify-between mb-4 flex-wrap gap-3">
        <div>
          <div className="text-lg font-bold" style={{ color: 'var(--accent-2)' }}>
            {t('ipqc.phieu.title')} — {machine.name.toUpperCase()}
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
            {t('ipqc.phieu.mgmt_code')}{' '}
            <span className="numeric" style={{ color: 'var(--text)' }}>
              {machine.form}
            </span>
          </div>
        </div>
        <div>
          {isOk ? (
            <span className="chip chip-green" style={{ fontSize: 13, padding: '4px 14px' }}>
              {t('ipqc.phieu.verdict_ok')}
            </span>
          ) : (
            <span className="chip chip-red" style={{ fontSize: 13, padding: '4px 14px' }}>
              {t('ipqc.phieu.verdict_ng')}
            </span>
          )}
        </div>
      </div>

      <div
        className="sheet-head mb-5 p-4"
        style={{
          background: 'rgba(15,22,38,0.5)',
          borderRadius: 10,
          border: '1px solid rgba(148,163,184,0.12)',
        }}
      >
        <div>
          {/* The lot's own máy số, read from its workbook header — the same value the list shows.
              Blank when the sheet carried none (WELD/PIN): show the em-dash rather than the
              machine's usual number, which would assert a machine the phiếu never named. */}
          <span className="k">
            {t(machine.id === 'GRIND' ? 'ipqc.grind.f.machine_no' : 'ipqc.phieu.f.machine_no')}:
          </span>{' '}
          <span className="v numeric">{detail.machineNo || '—'}</span>
        </div>
        {/* TAPE carries no real drawing number (sku = model code) — drop the field entirely. */}
        {machine.id !== 'TAPE' && (
          <div>
            <span className="k">{t('ipqc.phieu.f.drawing')}:</span>{' '}
            <span className="v">{detail.sku}</span>
          </div>
        )}
        <div>
          <span className="k">{t('ipqc.phieu.f.model')}:</span>{' '}
          <span className="v">{detail.model ?? '—'}</span>
        </div>
        {/* IpqcLotDetail has only one date field (inspectionDate); both "Ngày SX" and
            "Ngày kiểm tra" intentionally show the same value — mirrors the mockup layout. */}
        <div>
          <span className="k">{t('ipqc.phieu.f.prod_date')}:</span>{' '}
          <span className="v numeric">{fmtDate(detail.inspectionDate)}</span>
        </div>
        <div>
          <span className="k">{t('ipqc.phieu.f.prod_time')}:</span>{' '}
          <span className="v">{detail.shift ?? '—'}</span>
        </div>
        <div>
          <span className="k">{t('ipqc.phieu.f.operator')}:</span>{' '}
          <span className="v">{detail.operator ?? '—'}</span>
        </div>
        <div>
          <span className="k">{t('ipqc.phieu.f.insp_date')}:</span>{' '}
          <span className="v numeric">{fmtDate(detail.inspectionDate)}</span>
        </div>
        <div>
          <span className="k">{t('ipqc.phieu.f.confirmed_by')}:</span>{' '}
          <span className="v">{detail.confirmedBy ?? '—'}</span>
        </div>
        {/* Bản vẽ bobin / Bản vẽ pin — read from THIS lot's sheet header. A blank label dashes rather
            than falling back to the other drawing or to a constant, which is how every model used to
            display 50TC's bobin number. */}
        {(machine.extra ?? []).map((e) => (
          <div key={e.k}>
            <span className="k">{e.k}:</span>{' '}
            <span className="v numeric">{detail[e.field] || '—'}</span>
          </div>
        ))}
        {/* GRIND header extras (LOT, NCC, grind/run time, pressures, speed, drawing ver) come from the
            sheet header via detail.extra; an absent value dashes. */}
        {machine.id === 'GRIND' &&
          GRIND_EXTRA_FIELDS.map((key) => (
            <div key={key}>
              <span className="k">{t(`ipqc.grind.f.${GRIND_LABEL[key]}`)}:</span>{' '}
              <span className="v numeric">{String(detail.extra?.[key] ?? '') || '—'}</span>
            </div>
          ))}
      </div>
    </>
  );
}
