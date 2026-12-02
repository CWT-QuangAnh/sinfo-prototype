// ─── Phiếu đo — khuôn & CAV: CAV của từng mẫu, khai thiếu CAV, tuổi thọ khuôn ──
//
// Mỗi mẫu là 1 sản phẩm của đúng 1 CAV. Phiếu chỉ hoàn thành khi mọi mẫu đã chọn CAV; CAV đang chạy mà không có
// mẫu nào → người đo khai lý do (CAV bít / ngừng, hoặc có sản xuất nhưng không lấy mẫu). Manager duyệt xong → lô
// cộng vào tuổi thọ khuôn (molds.ts).

import { useState } from 'react';
import ModalShell from '@/components/common/ModalShell';
import { Req } from '../../components/bits';
import { cavLabel, cavRangeLabel, moldStatusOf } from '../../data/moldSeed';
import { fmtNum, numbersOf, statsOf } from '../../logic';
import { activeCavsOf, cavCoverage, moldRatio, pct, type Mold } from '../../molds';
import { displayName } from '../../store';
import { useTr } from '../../i18n';
import type { CavMissing, P2Item, P2Sheet } from '../../types';

export function MoldRatioChip({ ratio }: { ratio: number }) {
  const tr = useTr();
  const st = moldStatusOf(ratio);
  const cls = st === 'EXPIRED' ? 'chip-red' : st === 'WARN' ? 'chip-yellow' : 'chip-green';
  const label = st === 'EXPIRED' ? tr('quá tuổi thọ', '寿命超過') : st === 'WARN' ? tr('sắp hết', '寿命接近') : tr('bình thường', '正常');
  return <span className={`chip ${cls}`} title={tr('> 60% sắp hết · ≥ 100% quá tuổi thọ', '> 60% 接近 · ≥ 100% 超過')}>{pct(ratio)} · {label}</span>;
}

/** Ô "Khuôn" ở đầu phiếu. */
export function MoldHeaderItem({ mold }: { mold: Mold }) {
  const tr = useTr();
  const active = activeCavsOf(mold);
  return (
    <div>
      <dt>{tr('Khuôn', '金型')}</dt>
      <dd>
        <span className="numeric">{mold.moldCode}</span>
        <div className="hint">
          {cavRangeLabel(mold.cavs)}
          {mold.stoppedCavs.length > 0 && tr(` · đang chạy ${active.length}`, ` · 稼働 ${active.length}`)}
        </div>
        <div className="mt-1"><MoldRatioChip ratio={moldRatio(mold)} /></div>
      </dd>
    </div>
  );
}

/** Phủ CAV: số mẫu theo CAV, CAV đang chạy chưa có mẫu, nút chia CAV tự động. */
export function CavCoverageBanner({ sheet, mold, editable, onAuto }: { sheet: P2Sheet; mold: Mold; editable: boolean; onAuto: () => void }) {
  const tr = useTr();
  const cov = cavCoverage(sheet, mold);
  const bad = cov.unassigned > 0 || cov.missing.length > 0;
  return (
    <div className={`banner ${bad && !sheet.cavMissing ? 'banner-warn' : 'banner-info'}`} style={{ alignItems: 'center' }}>
      <span style={{ fontWeight: 600 }}>{tr('Mẫu theo CAV', 'CAV 別サンプル')}</span>
      <span className="flex gap-1 flex-wrap grow">
        {mold.cavs.map((c) => {
          const n = cov.counts.get(c) ?? 0;
          const stopped = mold.stoppedCavs.includes(c);
          const cls = n > 0 ? 'chip-cyan' : stopped ? 'chip-gray' : 'chip-red';
          const title = n > 0 ? tr(`${n} mẫu`, `${n} 個`) : stopped ? tr('CAV đang ngừng', '停止中') : tr('chưa có mẫu', 'サンプルなし');
          return (
            <span key={c} className={`chip ${cls} numeric`} title={title}>
              {cavLabel(c)}: {stopped && n === 0 ? tr('ngừng', '停止') : tr(`${n} mẫu`, `${n} 個`)}
            </span>
          );
        })}
      </span>
      {cov.unassigned > 0 && <span className="val-warn">{tr(`${cov.unassigned} mẫu chưa chọn CAV`, `CAV 未選択 ${cov.unassigned} 個`)}</span>}
      {editable && cov.unassigned > 0 && (
        <button type="button" className="btn btn-ghost" onClick={onAuto} title={tr('Lần lượt qua các CAV đang chạy, CAV ít mẫu trước', '稼働 CAV に順に割当')}>
          {tr('Chia CAV tự động', 'CAV 自動割当')}
        </button>
      )}
    </div>
  );
}

/** Lý do thiếu CAV người đo đã khai (Leader / Manager xem khi duyệt). */
export function CavMissingNote({ cm }: { cm: CavMissing }) {
  const tr = useTr();
  return (
    <div className="banner banner-warn">
      <span className="grow">
        {tr('Không có mẫu', 'サンプルなし')} {cm.cavs.map(cavLabel).join(', ')} —{' '}
        <b>{cm.stopped ? tr('CAV bít / ngừng sản xuất', 'CAV 閉塞・停止') : tr('có sản xuất nhưng không lấy mẫu', '生産ありだがサンプル未採取')}</b>: “{cm.reason}”
        <span className="muted"> · {displayName(cm.by)}</span>
      </span>
    </div>
  );
}

/** Phần lô đã cộng vào tuổi thọ khuôn (sau khi Manager duyệt). */
export function MoldUsageBanner({ sheet }: { sheet: P2Sheet }) {
  const tr = useTr();
  const u = sheet.moldUsage;
  if (!u) return null;
  const st = moldStatusOf(u.ratioAfter);
  return (
    <div className={`banner ${st === 'EXPIRED' ? 'banner-red' : st === 'WARN' ? 'banner-warn' : 'banner-info'}`}>
      <span className="grow">
        {tr('Đã cộng vào tuổi thọ khuôn', '金型寿命に加算')} <b className="numeric">{u.moldCode}</b>:{' '}
        <span className="numeric">
          {sheet.qty.toLocaleString()} pcs ÷ {u.activeCavs} CAV = +{u.shots.toLocaleString()} shot · {pct(u.ratioBefore)} → {pct(u.ratioAfter)}
        </span>
        {st === 'EXPIRED' && <b> — {tr('khuôn đã quá tuổi thọ, cần bảo dưỡng / thay khuôn', '寿命超過 — 保全・更新が必要')}</b>}
      </span>
    </div>
  );
}

/** Khai CAV không có mẫu khi hoàn thành đo. */
export function CavMissingModal({ missing, onClose, onConfirm }: { missing: number[]; onClose: () => void; onConfirm: (cm: Omit<CavMissing, 'by' | 'at'>) => void }) {
  const tr = useTr();
  const [stopped, setStopped] = useState<boolean | null>(null);
  const [reason, setReason] = useState('');
  return (
    <ModalShell onClose={onClose} labelledBy="p2-cav-missing-title" maxWidth={560}>
      <h2 id="p2-cav-missing-title" className="text-lg font-bold mb-2" style={{ color: 'var(--accent-2)' }}>{tr('Thiếu mẫu CAV', 'CAV サンプル不足')}</h2>
      <p className="mb-3">
        {tr('Khuôn còn CAV đang chạy nhưng phiếu không có mẫu nào:', '稼働中なのにサンプルがない CAV:')}{' '}
        {missing.map((c) => <span key={c} className="chip chip-red numeric mr-1">{cavLabel(c)}</span>)}
      </p>
      <div className="flex flex-col gap-2 mb-3">
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="radio" name="cav-missing" checked={stopped === true} onChange={() => setStopped(true)} />
          <span>
            {tr('CAV bít / ngừng sản xuất', 'CAV 閉塞・停止')}
            <div className="hint">{tr('Không ra sản phẩm → không tính vào số CAV đang chạy; shot của lô = SL ÷ số CAV còn chạy.', '製品なし → 稼働 CAV から除外。ショット = 数量 ÷ 稼働 CAV。')}</div>
          </span>
        </label>
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="radio" name="cav-missing" checked={stopped === false} onChange={() => setStopped(false)} />
          <span>
            {tr('Có sản xuất nhưng không lấy mẫu', '生産ありだがサンプル未採取')}
            <div className="hint">{tr('Leader / Manager xem lý do khi duyệt; Dashboard ghi vào "Lý do thiếu CAV".', 'リーダー / マネージャーが確認。Dashboard の「CAV 不足理由」に記録。')}</div>
          </span>
        </label>
      </div>
      <label className="field">
        <span>{tr('Lý do', '理由')}<Req /></span>
        <textarea className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tr('VD: CAV 16 bít từ 20/11 theo thông báo NCC', '例: CAV 16 は 11/20 から閉塞 (仕入先連絡)')} />
      </label>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Huỷ', 'キャンセル')}</button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={stopped == null || !reason.trim()}
          onClick={() => onConfirm({ cavs: missing, stopped: !!stopped, reason: reason.trim() })}
        >
          {tr('Hoàn thành đo', '測定完了')}
        </button>
      </div>
    </ModalShell>
  );
}

/** So số đo NCC và nội bộ theo từng CAV cho một hạng mục. */
export function NccCavCompare({ item, sheet }: { item: P2Item; sheet: P2Sheet }) {
  const tr = useTr();
  const nccVals = sheet.ncc?.points[item.no] ?? [];
  const nccCavs = sheet.ncc?.cavs?.[item.no];
  if (!nccCavs || !sheet.cavs || item.kind !== 'measure') return null;
  const byCav = new Map<number, { ncc: number[]; ours: number[] }>();
  const slot = (c: number) => byCav.get(c) ?? byCav.set(c, { ncc: [], ours: [] }).get(c)!;
  nccVals.forEach((v, i) => {
    const c = nccCavs[i];
    if (c != null) slot(c).ncc.push(v);
  });
  (sheet.values[item.key] ?? []).forEach((v, k) => {
    const c = sheet.cavs?.[k];
    if (c != null && typeof v === 'number') slot(c).ours.push(v);
  });
  if (byCav.size === 0) return null;
  const tol = item.lsl != null && item.usl != null ? item.usl - item.lsl : null;
  const rows = [...byCav.entries()].sort((a, b) => a[0] - b[0]);
  return (
    <div className="mt-4">
      <div className="section-label mb-2">{tr('Theo CAV', 'CAV 別')} · #{item.no} {item.name}</div>
      <table className="data-table">
        <thead>
          <tr>
            <th>CAV</th>
            <th className="num">n NCC</th>
            <th className="num">{tr('TB NCC', '仕入先平均')}</th>
            <th className="num">{tr('n nội bộ', '社内 n')}</th>
            <th className="num">{tr('TB nội bộ', '社内平均')}</th>
            <th className="num">{tr('Lệch TB / dung sai', '平均差 / 公差')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([c, g]) => {
            const n = statsOf(g.ncc, item.lsl, item.usl);
            const o = statsOf(numbersOf(g.ours), item.lsl, item.usl);
            const diff = n && o && tol ? ((o.mean - n.mean) / tol) * 100 : null;
            return (
              <tr key={c}>
                <td className="numeric">{cavLabel(c)}</td>
                <td className="num numeric">{n?.n ?? '—'}</td>
                <td className="num numeric">{fmtNum(n?.mean, 4)}</td>
                <td className="num numeric">{o?.n ?? '—'}</td>
                <td className="num numeric">{fmtNum(o?.mean, 4)}</td>
                <td className={`num numeric ${diff != null && Math.abs(diff) > 10 ? 'val-out' : ''}`}>{diff == null ? '—' : `${diff > 0 ? '+' : ''}${diff.toFixed(1)}%`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
