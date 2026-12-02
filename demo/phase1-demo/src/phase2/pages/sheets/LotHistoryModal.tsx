// Lịch sử lô nhập & mức kiểm của một mã IQC (lưu đồ AQL SMTV chạy trên lô nhập ở Dashboard, mới nhất trước).
// Dùng ở màn Quy tắc AQL (bấm dòng mã hàng) và ở form Tạo phiếu (bấm mức AQL).

import { Link } from 'react-router-dom';
import ModalShell from '@/components/common/ModalShell';
import { fmtDate } from '../../components/bits';
import type { AqlState, Severity } from '../../logic';
import { useTr } from '../../i18n';
import { SEVERITY_LABEL } from './CreateSheetModal';

const SEV_CHIP: Record<Severity, string> = { tightened: 'chip-red', normal: 'chip-cyan', reduced: 'chip-green' };

export default function LotHistoryModal({ code, state, onClose }: { code: string; state: AqlState; onClose: () => void }) {
  const tr = useTr();
  const rejected = state.steps.filter((s) => !s.accepted).length;
  const switches = state.steps.filter((s) => s.switchedTo).length;
  return (
    <ModalShell onClose={onClose} labelledBy="p2-aql-hist" maxWidth={820}>
      <div className="flex items-center justify-between mb-2">
        <h2 id="p2-aql-hist" className="text-lg font-bold" style={{ color: 'var(--accent-2)' }}>{tr('Lịch sử lô', 'ロット履歴')} · {code}</h2>
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Đóng', '閉じる')}</button>
      </div>
      <div className="hint mb-3 numeric">
        {tr(`${state.steps.length} lô · ${rejected} lô bị trả · ${switches} lần chuyển mức`, `${state.steps.length} ロット · 不合格 ${rejected} · 切替 ${switches} 回`)}
      </div>
      <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr><th>{tr('Ngày', '日付')}</th><th>{tr('Lô', 'ロット')}</th><th className="num">{tr('SL', '数量')}</th><th>{tr('Mức áp dụng', '適用水準')}</th><th>{tr('Kết quả', '結果')}</th><th>{tr('Chuyển mức', '切替')}</th></tr>
          </thead>
          <tbody>
            {[...state.steps].reverse().slice(0, 60).map((s) => (
              <tr key={s.lotId}>
                <td className="numeric">{fmtDate(s.date)}</td>
                <td><Link className="link numeric" to={`/iqc/phieu/${s.lotId}`}>{s.lotNo}</Link></td>
                <td className="num numeric">{s.qty.toLocaleString()}</td>
                <td><span className={`chip ${SEV_CHIP[s.severity]}`}>{tr(...SEVERITY_LABEL[s.severity])}</span></td>
                <td>{s.accepted ? <span className="chip chip-green">OK</span> : <span className="chip chip-red">NG</span>}</td>
                <td>{s.switchedTo ? <>→ <span className={`chip ${SEV_CHIP[s.switchedTo]}`}>{tr(...SEVERITY_LABEL[s.switchedTo])}</span></> : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ModalShell>
  );
}
