import { useRef, useState } from 'react';
import ModalShell from '@/components/common/ModalShell';
import REAL from '../../data/real.json';
import { sheetVerdicts } from '../../logic';
import { displayName, useP2 } from '../../store';
import type { Doc4M, P2Product, P2Sheet } from '../../types';
import { useTr } from '../../i18n';
import { Req, VerdictMark, fmtDateTime, toast } from '../../components/bits';

const CATS: [Doc4M['category'], string, string][] = [
  ['man', 'Người (Man)', '人 (Man)'],
  ['machine', 'Máy (Machine)', '機械 (Machine)'],
  ['material', 'Vật liệu (Material)', '材料 (Material)'],
  ['method', 'Phương pháp (Method)', '方法 (Method)'],
  ['design', 'Thay đổi thiết kế', '設計変更'],
];

type DesignChange = { ref: string; parts: string[]; rev: string; name: string; vendor: string; resultText: string; requested: string | null; issued: string | null; notice: string | null };

/** Đối sách NG / △ theo hạng mục + tài liệu 4M của phiếu. Ghi được: Leader / Manager / Admin, phiếu chưa duyệt xong. */
export default function CountermeasureModal({ product, sheet, canEdit, onClose }: { product: P2Product; sheet: P2Sheet; canEdit: boolean; onClose: () => void }) {
  const tr = useTr();
  const [tab, setTab] = useState<'cm' | '4m'>('cm');
  const setCm = useP2((s) => s.setCountermeasure);
  const addDoc = useP2((s) => s.addDoc4m);
  const removeDoc = useP2((s) => s.removeDoc4m);
  const v = sheetVerdicts(product, sheet);
  const flagged = [...v.ngItems, ...v.warnItems];
  const [editing, setEditing] = useState<string | null>(null);
  const [cause, setCause] = useState('');
  const [action, setAction] = useState('');
  const [files, setFiles] = useState<string[]>([]);
  const [cat, setCat] = useState<Doc4M['category']>('material');
  const fileRef = useRef<HTMLInputElement>(null);
  const cmFileRef = useRef<HTMLInputElement>(null);
  const code = product.code.split(' · ')[0];
  const changes = (REAL.designChanges as DesignChange[]).filter((c) => c.parts.includes(code));

  const startEdit = (key: string) => {
    const cur = sheet.countermeasures[key];
    setEditing(key);
    setCause(cur?.cause ?? '');
    setAction(cur?.action ?? '');
    setFiles(cur?.files ?? []);
  };

  return (
    <ModalShell onClose={onClose} labelledBy="p2-cm-title" maxWidth={900}>
      <div className="flex items-center justify-between mb-3">
        <h2 id="p2-cm-title" className="text-lg font-bold" style={{ color: 'var(--accent-2)' }}>
          {tr('Đối sách & tài liệu 4M', '対策・4M 資料')} · <span className="numeric">{sheet.code}</span>
        </h2>
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Đóng', '閉じる')}</button>
      </div>
      <div className="flex gap-2 mb-4">
        <button type="button" className={`tab ${tab === 'cm' ? 'active' : ''}`} onClick={() => setTab('cm')}>
          {tr('Đối sách NG / △', 'NG / △ 対策')} ({flagged.length})
        </button>
        <button type="button" className={`tab ${tab === '4m' ? 'active' : ''}`} onClick={() => setTab('4m')}>
          {tr('Tài liệu 4M', '4M 資料')} ({sheet.docs4m.length})
        </button>
      </div>
      {!canEdit && (
        <div className="banner banner-info">
          {sheet.status === 'approved'
            ? tr('Phiếu đã duyệt xong — chỉ xem.', '承認済み — 閲覧のみ。')
            : tr('Chỉ xem — đối sách và tài liệu 4M do Leader / Manager ghi.', '閲覧のみ — 対策・4M はリーダー / マネージャーが記入。')}
        </div>
      )}

      {tab === 'cm' && (
        <>
          {flagged.length === 0 && <div className="empty-state">{tr('Phiếu không có hạng mục NG / △.', 'NG / △ 項目なし。')}</div>}
          <div className="flex flex-col gap-3">
            {flagged.map((it) => {
              const cm = sheet.countermeasures[it.key];
              return (
                <div key={it.key} className="card" style={{ marginBottom: 0, padding: '14px 18px' }}>
                  <div className="flex items-center gap-3 flex-wrap">
                    <VerdictMark v={v.byItem[it.key]} />
                    <b>#{it.no} {it.name}</b>
                    <span className="hint numeric">{it.spec}</span>
                    {cm ? <span className="chip chip-green ml-auto">✓ {tr('Đã có đối sách', '対策済')}</span> : <span className="chip chip-red ml-auto">{tr('Chưa có đối sách', '対策未記入')}</span>}
                  </div>
                  {editing === it.key ? (
                    <div className="grid grid-cols-1 gap-3 mt-3">
                      <label className="field"><span>{tr('Nguyên nhân', '原因')}<Req /></span><textarea className="input" rows={2} value={cause} onChange={(e) => setCause(e.target.value)} /></label>
                      <label className="field"><span>{tr('Biện pháp / hành động', '対策・処置')}<Req /></span><textarea className="input" rows={2} value={action} onChange={(e) => setAction(e.target.value)} /></label>
                      <div className="flex items-center gap-2 flex-wrap">
                        <input ref={cmFileRef} type="file" multiple hidden onChange={(e) => { setFiles([...files, ...Array.from(e.target.files ?? []).map((f) => f.name)]); e.target.value = ''; }} />
                        <button type="button" className="btn btn-ghost" onClick={() => cmFileRef.current?.click()}>{tr('Đính kèm file', 'ファイル添付')}</button>
                        {files.map((f) => <span key={f} className="chip chip-gray">{f}</span>)}
                        <div className="ml-auto flex gap-2">
                          <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>{tr('Huỷ', 'キャンセル')}</button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={!cause.trim() || !action.trim()}
                            onClick={() => {
                              setCm(sheet.id, it.key, { cause: cause.trim(), action: action.trim(), files });
                              setEditing(null);
                              toast(tr('Đã lưu đối sách', '対策を保存しました'));
                            }}
                          >
                            {tr('Lưu', '保存')}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : cm ? (
                    <div className="mt-2 text-sm">
                      <div><span className="muted">{tr('Nguyên nhân', '原因')}:</span> {cm.cause}</div>
                      <div><span className="muted">{tr('Biện pháp', '対策')}:</span> {cm.action}</div>
                      {cm.files.length > 0 && <div className="flex gap-1 mt-1 flex-wrap">{cm.files.map((f) => <span key={f} className="chip chip-gray">{f}</span>)}</div>}
                      <div className="hint mt-1">{displayName(cm.by)} · {fmtDateTime(cm.at)}</div>
                      {canEdit && <button type="button" className="link mt-1" onClick={() => startEdit(it.key)}>{tr('Sửa', '編集')}</button>}
                    </div>
                  ) : (
                    canEdit && <button type="button" className="btn btn-primary mt-3" onClick={() => startEdit(it.key)}>{tr('Ghi đối sách', '対策を記入')}</button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === '4m' && (
        <>
          {canEdit && (
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              <select className="select" style={{ width: 220 }} value={cat} onChange={(e) => setCat(e.target.value as Doc4M['category'])}>
                {CATS.map(([k, vi, ja]) => <option key={k} value={k}>{tr(vi, ja)}</option>)}
              </select>
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  Array.from(e.target.files ?? []).forEach((f) => addDoc(sheet.id, { category: cat, title: f.name, fileName: f.name }));
                  e.target.value = '';
                }}
              />
              <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()}>{tr('Đính kèm tài liệu 4M', '4M 資料を添付')}</button>
            </div>
          )}
          {canEdit && changes.length > 0 && (
            <div className="card" style={{ marginBottom: 12, padding: '12px 16px' }}>
              <div className="section-label mb-2">{tr('Gắn từ bảng thay đổi thiết kế (設計変更管理 SMTV)', '設計変更管理表から紐付け')}</div>
              <div className="flex flex-wrap gap-2">
                {changes.map((c) => (
                  <button
                    key={c.ref}
                    type="button"
                    className="btn btn-ghost"
                    disabled={sheet.docs4m.some((d) => d.ref === c.ref)}
                    onClick={() => addDoc(sheet.id, { category: 'design', title: `${c.ref} · rev ${c.rev} · ${c.vendor}`, ref: c.ref })}
                    title={`${c.name} · ${c.resultText} · ${c.issued ?? ''}`}
                  >
                    {c.ref} · rev {c.rev}
                  </button>
                ))}
              </div>
            </div>
          )}
          {sheet.docs4m.length === 0 ? (
            <div className="empty-state">{tr('Chưa có tài liệu 4M.', '4M 資料なし。')}</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr><th>{tr('Loại', '区分')}</th><th>{tr('Tài liệu', '資料')}</th><th>{tr('Người gắn', '登録者')}</th><th>{tr('Thời gian', '日時')}</th><th /></tr>
              </thead>
              <tbody>
                {sheet.docs4m.map((d) => (
                  <tr key={d.id}>
                    <td>{tr(...(CATS.find((c) => c[0] === d.category)!.slice(1) as [string, string]))}</td>
                    <td>{d.title}</td>
                    <td>{displayName(d.by)}</td>
                    <td className="numeric">{fmtDateTime(d.at)}</td>
                    <td>{canEdit && <button type="button" className="link" onClick={() => removeDoc(sheet.id, d.id)}>{tr('Gỡ', '削除')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </ModalShell>
  );
}
