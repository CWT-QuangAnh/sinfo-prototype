import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ModalShell from '@/components/common/ModalShell';
import { useAuthStore } from '@/store/auth';
import P2Shell from '../components/P2Shell';
import { fmtDate, fmtDateTime, toast } from '../components/bits';
import { PRODUCTS } from '../data/catalog';
import { SEVERITIES, aqlStateOf, type AqlRules, type AqlState, type Severity } from '../logic';
import { displayName, roleOf, useP2 } from '../store';
import { SEVERITY_LABEL } from './sheets/CreateSheetModal';
import { useTr } from '../i18n';
import type { P2Product } from '../types';

const SEV_CHIP: Record<Severity, string> = { tightened: 'chip-red', normal: 'chip-cyan', reduced: 'chip-green' };

export default function AqlPage() {
  const tr = useTr();
  const rules = useP2((s) => s.aql);
  const updated = useP2((s) => s.aqlUpdated);
  const setAql = useP2((s) => s.setAql);
  const role = roleOf(useAuthStore((s) => s.user));
  const canEdit = role === 'admin' || role === 'manager';
  const [draft, setDraft] = useState<AqlRules | null>(null);
  const [filter, setFilter] = useState<Severity | 'ready' | ''>('');
  const [detail, setDetail] = useState<{ p: P2Product; st: AqlState } | null>(null);

  const parts = useMemo(
    () => PRODUCTS.filter((p) => p.phase1.kind === 'iqc').map((p) => ({ p, st: aqlStateOf((p.phase1 as { componentId: number }).componentId, rules) })),
    [rules],
  );
  const shown = parts.filter(({ st }) => !filter || (filter === 'ready' ? st.exemptReady : st.next === filter));
  const r = draft ?? rules;
  const setNum = (fn: (x: AqlRules, v: number) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = structuredClone(r);
    fn(next, Math.max(0, Number(e.target.value) || 0));
    setDraft(next);
  };
  const cellInput = (band: 'small' | 'large', sev: Severity, k: 'dimension' | 'visual') =>
    draft ? (
      <input className="input numeric" style={{ width: 70, textAlign: 'center' }} value={r.rows[band][sev][k]} onChange={setNum((x, v) => (x.rows[band][sev][k] = v))} />
    ) : (
      <b className="numeric">{r.rows[band][sev][k]}</b>
    );

  return (
    <P2Shell
      current={tr('Quy tắc lấy mẫu AQL', 'AQL サンプリングルール')}
      actions={
        canEdit &&
        (draft ? (
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>{tr('Huỷ', 'キャンセル')}</button>
            <button type="button" className="btn btn-primary" onClick={() => { setAql(draft); setDraft(null); toast(tr('Đã lưu — mức kiểm lô tới của mọi mã đã tính lại', '保存しました — 全品番の次ロット水準を再計算')); }}>{tr('Lưu', '保存')}</button>
          </>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setDraft(structuredClone(rules))}>{tr('Chỉnh sửa', '編集')}</button>
        ))
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4">
        <div className="panel p-5">
          <h2 className="section-label mb-1">{tr('Bảng số mẫu SMTV (Đạt 0 · Trả 1)', 'SMTV サンプル数表 (Ac0 · Re1)')}</h2>
          <p className="hint mb-3">{tr('"Sơ bộ" = Nới lỏng', '「予備」= 緩和')}</p>
          <table className="data-table">
            <thead>
              <tr>
                <th>{tr('Số lượng NVL', 'ロット数量')}</th>
                <th>{tr('Phạm vi', '範囲')}</th>
                {SEVERITIES.map((s) => <th key={s} className="center">{tr(...SEVERITY_LABEL[s])}</th>)}
              </tr>
            </thead>
            <tbody>
              {(['small', 'large'] as const).flatMap((band) =>
                (['visual', 'dimension'] as const).map((k, i) => (
                  <tr key={band + k}>
                    {i === 0 && (
                      <td rowSpan={2} className="numeric">
                        {band === 'small' ? (
                          <>2 — {draft ? <input className="input numeric" style={{ width: 90 }} value={r.lotBreak} onChange={setNum((x, v) => (x.lotBreak = v))} /> : r.lotBreak.toLocaleString()}</>
                        ) : (
                          <>{tr('trên', '超')} {r.lotBreak.toLocaleString()}</>
                        )}
                      </td>
                    )}
                    <td>{k === 'visual' ? tr('Ngoại quan', '外観') : tr('Kích thước', '寸法')}</td>
                    {SEVERITIES.map((s) => <td key={s} className="center">{cellInput(band, s, k)}</td>)}
                  </tr>
                )),
              )}
            </tbody>
          </table>
          {updated && <p className="hint mt-2">{tr('Sửa lần cuối', '最終更新')}: {displayName(updated.by)} · {fmtDateTime(updated.at)}</p>}
        </div>
        <div className="panel p-5">
          <h2 className="section-label mb-3">{tr('Lưu đồ chuyển mức (Follow chart)', '切替フロー (Follow chart)')}</h2>
          <div className="flex items-center flex-wrap gap-2 text-sm">
            <span className="chip chip-red">{tr('Kỹ (A)', 'きつい (A)')}</span>
            <span className="muted">→ {draft ? <input className="input numeric" style={{ width: 54 }} value={r.tightenedToNormal} onChange={setNum((x, v) => (x.tightenedToNormal = v))} /> : <b>{r.tightenedToNormal}</b>} {tr('lô OK →', 'ロット合格 →')}</span>
            <span className="chip chip-cyan">{tr('Thông thường (B)', '通常 (B)')}</span>
            <span className="muted">→ {draft ? <input className="input numeric" style={{ width: 54 }} value={r.normalToReduced} onChange={setNum((x, v) => (x.normalToReduced = v))} /> : <b>{r.normalToReduced}</b>} {tr('lô OK →', 'ロット合格 →')}</span>
            <span className="chip chip-green">{tr('Nới lỏng (C)', '緩和 (C)')}</span>
            <span className="muted">→ {draft ? <input className="input numeric" style={{ width: 54 }} value={r.reducedToExempt} onChange={setNum((x, v) => (x.reducedToExempt = v))} /> : <b>{r.reducedToExempt}</b>} {tr('lô OK → đánh giá rủi ro (F01-G-QC-PR-010) →', 'ロット合格 → リスク評価 (F01-G-QC-PR-010) →')}</span>
            <span className="chip chip-gray">{tr('Miễn kiểm (D)', '免除 (D)')}</span>
          </div>
          <ul className="hint mt-4 flex flex-col gap-1" style={{ listStyle: 'disc', paddingLeft: 18 }}>
            <li>{tr('Lô đầu khuôn mới kiểm mức Kỹ.', '新金型の初ロットはきつい検査。')}</li>
            <li>{tr('1 lô NG ở bất kỳ mức nào → về Kỹ.', 'いずれかの水準で 1 ロット NG → きつい検査へ。')}</li>
            <li>{tr('Chỉ mã có trong danh sách miễn kiểm đã duyệt mới thật sự miễn kiểm; mã đủ lô mà chưa có trong danh sách ghi "Đủ ĐK đánh giá rủi ro".', '承認済み免除リストの品番のみ免除。条件達成のみの品番は「リスク評価可」と表示。')}</li>
            <li>{tr('Lịch sử lô = các lô nhập IQC ở Dashboard (12 tháng gần nhất).', 'ロット履歴 = Dashboard の IQC 受入ロット (直近12か月)。')}</li>
          </ul>
        </div>
      </div>

      <div className="panel p-5">
        <div className="flex items-center gap-3 mb-3 flex-wrap">
          <h2 className="section-label">{tr('Mức kiểm lô tới theo mã hàng', '品番別 次ロット検査水準')}</h2>
          <div className="flex gap-1 ml-auto flex-wrap">
            {([['', 'Tất cả', 'すべて'], ['tightened', 'Kỹ', 'きつい'], ['normal', 'Thông thường', '通常'], ['reduced', 'Nới lỏng', '緩和'], ['ready', 'Đủ ĐK đánh giá rủi ro', 'リスク評価可']] as const).map(([k, vi, ja]) => {
              const n = k === '' ? parts.length : k === 'ready' ? parts.filter((x) => x.st.exemptReady).length : parts.filter((x) => x.st.next === k).length;
              return (
                <button key={k} type="button" className={`tab ${filter === k ? 'active' : ''}`} style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => setFilter(k)}>
                  {tr(vi, ja)} · {n}
                </button>
              );
            })}
          </div>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>{tr('Mã hàng', '品番')}</th>
              <th>{tr('NCC', '仕入先')}</th>
              <th className="num">{tr('Số lô (12 th)', 'ロット数 (12か月)')}</th>
              <th className="num">{tr('Lô NG', 'NG ロット')}</th>
              <th>{tr('Lô tới', '次ロット')}</th>
              <th>{tr('Tiến độ trong mức', '水準内の進捗')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ p, st }) => (
              <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => setDetail({ p, st })}>
                <td className="numeric"><b>{p.code}</b> <span className="hint">{p.name}</span>{p.real && <span style={{ color: 'var(--accent)' }}> ★</span>}</td>
                <td>{p.partnerName}</td>
                <td className="num numeric">{st.steps.length}</td>
                <td className="num numeric">{st.steps.filter((s) => !s.accepted).length || '—'}</td>
                <td><span className={`chip ${SEV_CHIP[st.next]}`}>{tr(...SEVERITY_LABEL[st.next])}</span></td>
                <td className="hint">
                  {st.exemptReady
                    ? tr('Đủ điều kiện đánh giá rủi ro → miễn kiểm', 'リスク評価→免除の条件達成')
                    : tr(`${st.streak} lô OK liên tiếp · còn ${st.toNext} lô để chuyển mức`, `連続合格 ${st.streak} · あと ${st.toNext} ロットで切替`)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detail && (
        <ModalShell onClose={() => setDetail(null)} labelledBy="p2-aql-hist" maxWidth={820}>
          <div className="flex items-center justify-between mb-3">
            <h2 id="p2-aql-hist" className="text-lg font-bold" style={{ color: 'var(--accent-2)' }}>{tr('Lịch sử lô', 'ロット履歴')} · {detail.p.code}</h2>
            <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>{tr('Đóng', '閉じる')}</button>
          </div>
          <table className="data-table">
            <thead>
              <tr><th>{tr('Ngày', '日付')}</th><th>{tr('Lô', 'ロット')}</th><th className="num">{tr('SL', '数量')}</th><th>{tr('Mức áp dụng', '適用水準')}</th><th>{tr('Kết quả', '結果')}</th><th>{tr('Chuyển mức', '切替')}</th></tr>
            </thead>
            <tbody>
              {[...detail.st.steps].reverse().slice(0, 60).map((s) => (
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
        </ModalShell>
      )}
    </P2Shell>
  );
}
