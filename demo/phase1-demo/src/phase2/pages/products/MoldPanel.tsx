// Tab "Khuôn & CAV" của mã hàng IQC: tuổi thọ khuôn (shot đã dùng / shot tối đa), CAV đang chạy / ngừng,
// nhật ký các lô đã cộng (mỗi phiếu IQC Manager duyệt). Manager / Admin sửa danh sách CAV, CAV ngừng, shot tối đa.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Req, fmtDateTime, toast } from '../../components/bits';
import { cavLabel, cavRangeLabel, cavRangeText } from '../../data/moldSeed';
import { activeCavsOf, moldRatio, pcsCapOf, pcsUsedOf, pct, useMolds, type Mold } from '../../molds';
import { displayName } from '../../store';
import { useTr } from '../../i18n';
import { MoldRatioChip } from '../measure/CavPanel';
import type { P2Product } from '../../types';

const parseCavs = (t: string): number[] | null => {
  const out = new Set<number>();
  for (const part of t.split(/[,\s]+/).filter(Boolean)) {
    const m = /^#?(\d+)(?:-#?(\d+))?$/.exec(part);
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (b < a || b - a > 64) return null;
    for (let c = a; c <= b; c++) out.add(c);
  }
  return [...out].sort((x, y) => x - y);
};

export default function MoldPanel({ product, canEdit }: { product: P2Product; canEdit: boolean }) {
  const tr = useTr();
  const molds = useMolds((s) => s.molds).filter((m) => m.partCode === product.code.split(' · ')[0]);
  if (molds.length === 0) return <div className="empty-state">{tr('Mã này chưa có khuôn trong sổ khuôn.', 'この品番の金型は未登録です。')}</div>;
  return (
    <div className="flex flex-col gap-4">
      {molds.map((m) => <MoldCard key={m.id} mold={m} canEdit={canEdit} />)}
      <p className="hint">
        {tr(
          'Shot của lô = SL lô ÷ số CAV đang chạy (CAV bít / ngừng không ra sản phẩm). Tỉ lệ = shot đã dùng ÷ shot tối đa; > 60% sắp hết, ≥ 100% quá tuổi thọ (như Dashboard). PCS tương đương = shot × tổng CAV — đơn vị cột "Shot hiện tại" ở màn Tuổi thọ khuôn của Dashboard.',
          'ロットのショット = 数量 ÷ 稼働 CAV。比率 = 使用ショット ÷ 最大ショット。> 60% 接近、≥ 100% 超過 (Dashboard と同じ)。PCS 換算 = ショット × 全 CAV。',
        )}
      </p>
    </div>
  );
}

function MoldCard({ mold, canEdit }: { mold: Mold; canEdit: boolean }) {
  const tr = useTr();
  const update = useMolds((s) => s.update);
  const [edit, setEdit] = useState<{ cavs: string; stopped: string; cap: string } | null>(null);
  const active = activeCavsOf(mold);

  const save = () => {
    if (!edit) return;
    const cavs = parseCavs(edit.cavs);
    const stopped = parseCavs(edit.stopped || '');
    const cap = Number(edit.cap);
    if (!cavs || cavs.length === 0 || !stopped || !(cap > 0)) {
      toast(tr('Kiểm tra lại: CAV dạng "9-16" hoặc "5, 6, 7", shot tối đa > 0', '入力を確認: CAV は "9-16" / "5, 6, 7"、最大ショット > 0'), true);
      return;
    }
    if (stopped.some((c) => !cavs.includes(c))) {
      toast(tr('CAV ngừng phải nằm trong danh sách CAV của khuôn', '停止 CAV は金型の CAV に含めてください'), true);
      return;
    }
    update(mold.id, { cavs, stoppedCavs: stopped, shotsCap: cap });
    setEdit(null);
    toast(tr('Đã lưu thông tin khuôn', '金型情報を保存しました'));
  };

  return (
    <div className="panel p-5">
      <div className="flex items-center gap-3 flex-wrap mb-3">
        <h2 className="text-base font-bold numeric">{mold.moldCode}</h2>
        <span className="muted numeric">{mold.assetNo} · {mold.model} · {mold.supplierCode}</span>
        <MoldRatioChip ratio={moldRatio(mold)} />
        {mold.simulated && <span className="chip chip-gray" title={tr('Chưa có sổ "THEO DÕI TUỔI THỌ KHUÔN" thật — shot tối đa / shot đầu kỳ là số giả lập', '金型寿命台帳なし — ショット数は模擬')}>{tr('shot giả lập', 'ショット模擬')}</span>}
        {canEdit && !edit && (
          <button
            type="button"
            className="btn btn-ghost ml-auto"
            onClick={() => setEdit({ cavs: cavRangeText(mold.cavs).replace(/ /g, ''), stopped: mold.stoppedCavs.join(', '), cap: String(mold.shotsCap) })}
          >
            {tr('Sửa khuôn', '金型編集')}
          </button>
        )}
      </div>

      {edit ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
          <label className="field">
            <span>{tr('CAV của khuôn', '金型 CAV')}<Req /></span>
            <input className="input numeric" value={edit.cavs} onChange={(e) => setEdit({ ...edit, cavs: e.target.value })} placeholder="9-16" />
          </label>
          <label className="field">
            <span>{tr('CAV bít / ngừng', '閉塞・停止 CAV')}</span>
            <input className="input numeric" value={edit.stopped} onChange={(e) => setEdit({ ...edit, stopped: e.target.value })} placeholder="16" />
          </label>
          <label className="field">
            <span>{tr('Shot tối đa', '最大ショット')}<Req /></span>
            <input className="input numeric" type="number" min={1} value={edit.cap} onChange={(e) => setEdit({ ...edit, cap: e.target.value })} />
          </label>
          <div className="md:col-span-3 flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setEdit(null)}>{tr('Huỷ', 'キャンセル')}</button>
            <button type="button" className="btn btn-primary" onClick={save}>{tr('Lưu', '保存')}</button>
          </div>
        </div>
      ) : (
        <dl className="kv-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
          <div><dt>CAV</dt><dd className="numeric">{mold.cavs.length} ({cavRangeLabel(mold.cavs)})</dd></div>
          <div>
            <dt>{tr('CAV đang chạy', '稼働 CAV')}</dt>
            <dd className="numeric">
              {active.length}
              {mold.stoppedCavs.length > 0 && <span className="val-warn"> · {tr('ngừng', '停止')} {mold.stoppedCavs.map(cavLabel).join(', ')}</span>}
            </dd>
          </div>
          <div><dt>{tr('Shot đã dùng / tối đa', '使用 / 最大ショット')}</dt><dd className="numeric">{mold.usedShots.toLocaleString()} / {mold.shotsCap.toLocaleString()}</dd></div>
          <div><dt>{tr('PCS tương đương / tối đa', 'PCS 換算 / 最大')}</dt><dd className="numeric">{pcsUsedOf(mold).toLocaleString()} / {pcsCapOf(mold).toLocaleString()}</dd></div>
          <div><dt>{tr('Còn lại', '残り')}</dt><dd className="numeric">{Math.max(0, mold.shotsCap - mold.usedShots).toLocaleString()} shot ≈ {(Math.max(0, mold.shotsCap - mold.usedShots) * active.length).toLocaleString()} pcs</dd></div>
        </dl>
      )}

      <div className="mt-3" style={{ height: 8, borderRadius: 4, background: 'rgba(148,163,184,0.15)', overflow: 'hidden' }}>
        <div
          style={{
            width: `${Math.min(100, moldRatio(mold) * 100)}%`, height: '100%',
            background: moldRatio(mold) >= 1 ? 'var(--danger)' : moldRatio(mold) > 0.6 ? 'var(--warn)' : 'var(--success)',
          }}
        />
      </div>

      <h3 className="section-label mt-4 mb-2">{tr('Lô đã cộng vào khuôn', '加算済みロット')}</h3>
      {mold.log.length === 0 ? (
        <div className="hint">{tr('Chưa có lô nào được cộng trong phiên demo — Manager duyệt phiếu IQC của mã này để cộng.', 'このデモではまだ加算なし — マネージャーが IQC 検査票を承認すると加算。')}</div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>{tr('Thời gian', '日時')}</th>
              <th>{tr('Phiếu', '検査票')}</th>
              <th>{tr('Lô', 'ロット')}</th>
              <th className="num">{tr('SL', '数量')}</th>
              <th className="num">{tr('CAV chạy', '稼働 CAV')}</th>
              <th className="num">Shot</th>
              <th className="num">{tr('Tỉ lệ', '比率')}</th>
              <th>{tr('Người duyệt', '承認者')}</th>
            </tr>
          </thead>
          <tbody>
            {mold.log.map((u) => (
              <tr key={`${u.sheetId}-${u.at}`}>
                <td className="numeric">{fmtDateTime(u.at)}</td>
                <td className="numeric"><Link to={`/p2/sheets/${u.sheetId}`}>{u.sheetCode}</Link></td>
                <td className="numeric">{u.lotNo}</td>
                <td className="num numeric">{u.qty.toLocaleString()}</td>
                <td className="num numeric">{u.activeCavs}</td>
                <td className="num numeric">+{u.shots.toLocaleString()}</td>
                <td className={`num numeric ${u.ratioAfter >= 1 ? 'val-out' : u.ratioAfter > 0.6 ? 'val-warn' : ''}`}>{pct(u.ratioBefore)} → {pct(u.ratioAfter)}</td>
                <td>{displayName(u.by)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
