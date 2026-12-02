// Mã hàng — như Master data → Mã hàng của c-QMS: mỗi mã có Checksheet form (file Excel của khách + hạng mục).
// CWT-CQMS dùng 4 mã thật; danh mục mã mẫu của Dashboard không đưa vào đây.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/auth';
import NewProductModal from './NewProductModal';
import P2Shell from '../../components/P2Shell';
import { TypeChip, partnerLabel } from '../../components/bits';
import { templateOf, useProducts } from '../../data/catalog';
import { cellsOf } from '../../excel/checksheetExport';
import { aqlStateOf } from '../../logic';
import { roleOf, useP2 } from '../../store';
import { SEVERITY_LABEL } from '../sheets/CreateSheetModal';
import { useTr } from '../../i18n';
import { drawingOf, guideOf, useMedia } from '../../media';

export default function ProductListPage() {
  const tr = useTr();
  const navigate = useNavigate();
  const sheets = useP2((s) => s.sheets);
  const aql = useP2((s) => s.aql);
  const media = useMedia();
  const PRODUCTS = useProducts();
  const role = roleOf(useAuthStore((s) => s.user));
  const canEdit = role === 'admin' || role === 'manager';
  const [adding, setAdding] = useState(false);
  return (
    <P2Shell current={tr('Mã hàng', '品番')}>
      <div className="panel p-4 mb-4 flex items-center gap-3">
        <span className="hint ml-auto" style={{ whiteSpace: 'nowrap' }}>{PRODUCTS.length} {tr('mã', '品番')}</span>
        {canEdit && (
          <button type="button" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }} onClick={() => setAdding(true)}>+ {tr('Thêm mã hàng từ checksheet Excel', 'チェックシート Excel から品番追加')}</button>
        )}
      </div>
      <div className="panel overflow-hidden">
        <table className="detail">
          <thead>
            <tr>
              <th>{tr('Mã hàng', '品番')}</th>
              <th>{tr('Loại', '種別')}</th>
              <th>{tr('NCC / Khách hàng / Công đoạn', '仕入先 / 顧客 / 工程')}</th>
              <th>{tr('Checksheet form', 'チェックシート様式')}</th>
              <th className="num">{tr('Hạng mục', '項目')}</th>
              <th>{tr('Hướng dẫn đo · bản vẽ', '測定手順 · 図面')}</th>
              <th>{tr('AQL lô tới', '次ロット AQL')}</th>
              <th className="num">{tr('Phiếu', '検査票')}</th>
            </tr>
          </thead>
          <tbody>
            {PRODUCTS.map((p) => {
              const tpl = templateOf(p);
              const st = p.phase1.kind === 'iqc' ? aqlStateOf(p.phase1.componentId, aql) : null;
              return (
                <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/p2/products/${p.id}`)}>
                  <td>
                    <div className="numeric" style={{ fontWeight: 700, color: 'var(--accent)' }}>{p.code}{p.real && ' ★'}{p.createdHere && <span className="chip chip-yellow ml-1">{tr('mới', '新規')}</span>}</div>
                    <div className="hint">{p.name}</div>
                  </td>
                  <td><TypeChip type={p.type} /></td>
                  <td>{p.partnerName}<div className="hint">{partnerLabel(tr, p.type)}</div></td>
                  <td>
                    {tpl ? <>{tpl.fileName}<div className="hint">{p.formNo ?? ''}{cellsOf(p) ? '' : ` · ${tr('chưa gắn ô ghi số', '記入セル未設定')}`}</div></> : <span className="muted">—</span>}
                  </td>
                  <td className="num numeric">{p.items.length}<div className="hint">v{p.formVersion ?? 1}</div></td>
                  <td>
                    {(() => {
                      const g = p.items.filter((it) => guideOf(p, it, media)).length;
                      const d = drawingOf(p, media);
                      return (
                        <>
                          {d && <span className="chip chip-cyan">{tr('Bản vẽ', '図面')}</span>}{' '}
                          {g > 0 && <span className="chip chip-cyan">{tr(`Hướng dẫn ${g}/${p.items.length}`, `手順 ${g}/${p.items.length}`)}</span>}
                          {!d && !g && <span className="muted">—</span>}
                        </>
                      );
                    })()}
                  </td>
                  <td>{st ? tr(...SEVERITY_LABEL[st.next]) : p.type === 'IQC' ? tr('Kỹ (A) · mã mới', 'きつい (A) · 新規') : <span className="muted">{tr('theo form khách', '顧客様式')}</span>}</td>
                  <td className="num numeric">{sheets.filter((s) => s.productId === p.id).length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {adding && <NewProductModal onClose={() => setAdding(false)} />}
    </P2Shell>
  );
}
