import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '@/store/auth';
import P2Shell from '../../components/P2Shell';
import { StatusChip, TypeChip, VerdictMark, fmtDateTime } from '../../components/bits';
import { productForSheet } from '../../data/catalog';
import { missingCountermeasures, sheetVerdicts } from '../../logic';
import { displayName, roleOf, useP2 } from '../../store';
import type { InspType } from '../../types';
import { useTr } from '../../i18n';
import CreateSheetModal from './CreateSheetModal';

type StatusFilter = 'all' | 'open' | 'leader' | 'manager' | 'approved' | 'nocm' | 'mine';

export default function SheetListPage() {
  const tr = useTr();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const role = roleOf(user);
  const sheets = useP2((s) => s.sheets);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const status = (params.get('status') as StatusFilter) || 'all';
  const type = (params.get('type') as InspType | null) ?? null;

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const rows = useMemo(
    () =>
      sheets
        .map((s) => ({ s, p: productForSheet(s) }))
        .filter(({ s, p }) => {
          if (type && p.type !== type) return false;
          if (status === 'open' && !(s.status === 'waiting' || s.status === 'measuring')) return false;
          if ((status === 'leader' || status === 'manager' || status === 'approved') && s.status !== status) return false;
          if (status === 'nocm' && (s.status === 'approved' || missingCountermeasures(p, s).length === 0)) return false;
          if (status === 'mine' && s.assignee !== user?.username) return false;
          const text = `${s.code} ${p.code} ${p.name} ${p.partnerName} ${s.lotNo}`.toLowerCase();
          return !q.trim() || text.includes(q.trim().toLowerCase());
        }),
    [sheets, type, status, q, user],
  );

  const canCreate = role !== 'viewer';
  const FILTERS: [StatusFilter, string, string][] = [
    ['all', 'Tất cả', 'すべて'],
    ['mine', 'Việc của tôi', '自分の担当'],
    ['open', 'Chờ đo / đang đo', '測定待ち / 測定中'],
    ['leader', 'Chờ Leader', 'リーダー待ち'],
    ['manager', 'Chờ Manager', 'マネージャー待ち'],
    ['approved', 'Đã duyệt', '承認済み'],
    ['nocm', 'NG/△ chưa đối sách', 'NG/△ 対策未記入'],
  ];

  return (
    <P2Shell current={tr('Phiếu kiểm tra', '検査票')}>
      <div className="panel p-4 mb-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-1 flex-wrap">
          {FILTERS.map(([k, vi, ja]) => (
            <button key={k} type="button" className={`tab ${status === k ? 'active' : ''}`} style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => setParam('status', k === 'all' ? null : k)}>
              {tr(vi, ja)}
            </button>
          ))}
        </div>
        <select className="select" style={{ width: 140 }} value={type ?? ''} onChange={(e) => setParam('type', e.target.value || null)}>
          <option value="">{tr('Mọi loại', '全種別')}</option>
          <option value="IQC">IQC</option>
          <option value="IPQC">IPQC</option>
          <option value="OQC">OQC</option>
        </select>
        <input className="input" style={{ width: 280 }} placeholder={tr('Tìm mã phiếu, mã hàng, lô…', '検査票番号・品番・ロットで検索…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="hint ml-auto">{rows.length} {tr('phiếu', '件')}</span>
        {canCreate && (
          <button type="button" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }} onClick={() => setCreating(true)}>
            + {tr('Tạo phiếu kiểm tra', '検査票作成')}
          </button>
        )}
      </div>

      <div className="panel overflow-hidden">
        <div style={{ overflowX: 'auto' }}>
          <table className="detail">
            <thead>
              <tr>
                <th>{tr('Mã phiếu', '検査票番号')}</th>
                <th>{tr('Loại', '種別')}</th>
                <th>{tr('Mã hàng', '品番')}</th>
                <th>{tr('Đối tác', '取引先')}</th>
                <th>{tr('Lô', 'ロット')}</th>
                <th className="num">{tr('SL lô', '数量')}</th>
                <th className="num">{tr('Đã đo', '測定済')}</th>
                <th>{tr('Kết quả', '判定')}</th>
                <th>{tr('Trạng thái', '状態')}</th>
                <th>{tr('Người đo', '測定者')}</th>
                <th>{tr('Tạo lúc', '作成日時')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={11} className="empty-state">{tr('Không có phiếu phù hợp', '該当する検査票なし')}</td>
                </tr>
              )}
              {rows.map(({ s, p }) => {
                const v = sheetVerdicts(p, s);
                const noCm = s.status !== 'approved' && missingCountermeasures(p, s).length > 0;
                return (
                  <tr key={s.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/p2/sheets/${s.id}`)}>
                    <td>
                      <Link to={`/p2/sheets/${s.id}`} className="link numeric" onClick={(e) => e.stopPropagation()}>{s.code}</Link>
                      <div className="flex gap-1 mt-1">
                        {s.ncc && <span className="chip chip-cyan" title={s.ncc.fileName}>NCC</span>}
                        {s.docs4m.length > 0 && <span className="chip chip-cyan">4M</span>}
                        {noCm && <span className="chip chip-red">{tr('Thiếu đối sách', '対策未記入')}</span>}
                        {s.demo && <span className="chip chip-gray">demo</span>}
                      </div>
                    </td>
                    <td><TypeChip type={p.type} /></td>
                    <td>
                      <div className="numeric" style={{ fontWeight: 600 }}>{p.code}{p.real && <span title={tr('Mã thật của khách', '実データ')} style={{ color: 'var(--accent)' }}> ★</span>}</div>
                      <div className="hint">{p.name}</div>
                    </td>
                    <td>{p.partnerName}</td>
                    <td className="numeric">{s.lotNo}</td>
                    <td className="num numeric">{s.qty.toLocaleString()}</td>
                    <td className="num numeric">{v.filled}/{v.total}</td>
                    <td><VerdictMark v={v.overall} /></td>
                    <td><StatusChip sheet={s} /></td>
                    <td>{displayName(s.assignee)}</td>
                    <td className="numeric">{fmtDateTime(s.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {creating && <CreateSheetModal onClose={() => setCreating(false)} />}
    </P2Shell>
  );
}
