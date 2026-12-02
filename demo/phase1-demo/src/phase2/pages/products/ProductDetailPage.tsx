// Chi tiết mã hàng: Checksheet form · Hạng mục kiểm tra (xem / sửa → phiên bản form mới) · Bản vẽ & hướng dẫn đo · Khuôn & CAV (IQC có khuôn).

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuthStore } from '@/store/auth';
import P2Shell from '../../components/P2Shell';
import { TypeChip, fmtDateTime, partnerLabel, toast } from '../../components/bits';
import { productById, templateOf, useCatalog } from '../../data/catalog';
import { aqlStateOf } from '../../logic';
import { displayName, hasMold, roleOf, useP2 } from '../../store';
import MoldPanel from './MoldPanel';
import { SEVERITY_LABEL } from '../sheets/CreateSheetModal';
import GuideModal from '../measure/GuideModal';
import DrawingGuidePanel from './DrawingGuidePanel';
import { guideOf, useMedia } from '../../media';
import ChecksheetFormPanel from './ChecksheetFormPanel';
import ItemEditor, { itemsFromRows, rowsFromItems, validateRows, type EditRow } from './ItemEditor';
import { useTr } from '../../i18n';
import type { P2Item, ProductForm } from '../../types';

type Tab = 'form' | 'items' | 'media' | 'mold';

export default function ProductDetailPage() {
  const tr = useTr();
  const { id } = useParams();
  useCatalog((s) => s.version);
  const saveForm = useCatalog((s) => s.saveForm);
  const product = productById(id ?? '');
  const aql = useP2((s) => s.aql);
  const sheets = useP2((s) => s.sheets);
  const role = roleOf(useAuthStore((s) => s.user));
  const canEdit = role === 'admin' || role === 'manager';
  const [tab, setTab] = useState<Tab>('form');
  const [guide, setGuide] = useState<P2Item | null>(null);
  const media = useMedia();
  // Bản nháp khi sửa hạng mục; `draftForm` = file mới khi áp dụng kết quả import AI.
  const [draft, setDraft] = useState<EditRow[] | null>(null);
  const [draftForm, setDraftForm] = useState<ProductForm | undefined>(undefined);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);

  if (!product) {
    return (
      <P2Shell current="—" parent={{ label: tr('Mã hàng', '品番'), to: '/p2/products' }} backTo="/p2/products">
        <div className="empty-state">{tr('Không tìm thấy mã hàng', '品番が見つかりません')}</div>
      </P2Shell>
    );
  }
  const st = product.phase1.kind === 'iqc' ? aqlStateOf(product.phase1.componentId, aql) : null;
  const tpl = templateOf(product);
  const productSheets = sheets.filter((s) => s.productId === product.id);
  const openOld = productSheets.filter((s) => s.status !== 'approved' && (s.formVersion ?? 1) < (product.formVersion ?? 1)).length;
  const tabs: [Tab, string, string][] = [
    ['form', 'Checksheet form', 'チェックシート様式'],
    ['items', `Hạng mục kiểm tra · ${product.items.length}`, `検査項目 · ${product.items.length}`],
    ['media', 'Bản vẽ & hướng dẫn đo', '図面・測定手順'],
    ...(hasMold(product) ? [['mold', 'Khuôn & CAV', '金型・CAV'] as [Tab, string, string]] : []),
  ];

  const startEdit = (rows?: EditRow[], form?: ProductForm, why = '') => {
    setDraft(rows ?? rowsFromItems(product.items));
    setDraftForm(form);
    setNote(why);
    setTried(false);
    setTab('items');
  };
  const errors = draft ? validateRows(draft, tr) : {};
  const save = () => {
    if (!draft) return;
    setTried(true);
    if (Object.keys(errors).length || draft.length === 0) return;
    const next = saveForm(product.id, itemsFromRows(draft), note.trim() || 'Sửa hạng mục', draftForm);
    toast(tr(`Đã lưu checksheet form v${next.formVersion} (${next.items.length} hạng mục). Phiếu tạo từ giờ dùng phiên bản này.`, `様式 v${next.formVersion} を保存 (${next.items.length} 項目)。以降の検査票はこの版を使用。`));
    setDraft(null);
    setDraftForm(undefined);
  };

  return (
    <P2Shell current={<span className="numeric">{product.code}</span>} parent={{ label: tr('Mã hàng', '品番'), to: '/p2/products' }} backTo="/p2/products">
      <div className="panel p-5 mb-4">
        <div className="flex items-center gap-3 flex-wrap">
          <TypeChip type={product.type} />
          <h1 className="page-title text-xl font-bold numeric">{product.code}{product.real && ' ★'}</h1>
          {product.createdHere && <span className="chip chip-yellow">{tr('Thêm mới trên CWT-CQMS', 'CWT-CQMS で追加')}</span>}
          <span className="muted">{product.name}</span>
          <span className="chip chip-cyan">{tr('Checksheet form', '様式')} v{product.formVersion ?? 1}</span>
          <div className="ml-auto flex gap-2">
            <Link className="btn btn-ghost" to={`/p2/spc?type=${product.type}&p=${product.id}`}>SPC</Link>
            <Link className="btn btn-ghost" to={`/p2/sheets?type=${product.type}`}>{tr('Phiếu kiểm tra', '検査票')} · {productSheets.length}</Link>
          </div>
        </div>
        <dl className="kv-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
          <div><dt>{partnerLabel(tr, product.type)}</dt><dd>{product.partnerName}</dd></div>
          {product.model && <div><dt>Model</dt><dd className="numeric">{product.model}</dd></div>}
          {product.customerPartNo && <div><dt>{tr('Mã của khách', '客先品番')}</dt><dd className="numeric">{product.customerPartNo}</dd></div>}
          <div><dt>{tr('Form', '様式')}</dt><dd className="numeric">{product.formNo ?? '—'}</dd></div>
          <div><dt>{tr('File checksheet', 'チェックシート')}</dt><dd>{tpl?.fileName ?? '—'}</dd></div>
          <div>
            <dt>{tr('Số mẫu', 'サンプル数')}</dt>
            <dd>
              {st ? <>{tr('Bảng AQL SMTV', 'SMTV AQL 表')} · {tr('lô tới', '次ロット')} {tr(...SEVERITY_LABEL[st.next])}</>
                : product.type === 'IQC' ? tr('Kỹ (A)', 'きつい (A)')
                : `N = ${product.defaultSamples} (${tr('theo form khách', '顧客様式')})`}
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex gap-2 mb-4">
        {tabs.map(([k, vi, ja]) => (
          <button key={k} type="button" className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{tr(vi, ja)}</button>
        ))}
      </div>

      {tab === 'form' && (
        <ChecksheetFormPanel
          product={product}
          // Hạng mục cũ không có ô ghi số trong file (vd ngoại quan ghi ngoài bảng) được giữ lại, đặt cuối danh sách.
          onApply={canEdit ? (rows, form) => startEdit([...rows, ...rowsFromItems(product.items.filter((it) => !it.cell))], form,tr('Cập nhật theo checksheet Excel mới (AI đọc)', '新しいチェックシート Excel で更新 (AI 読取)')) : undefined}
        />
      )}

      {tab === 'items' && (
        <>
          {draft ? (
            <div className="panel p-4">
              <div className="flex items-center gap-3 mb-3 flex-wrap">
                <span className="section-label">{tr(`Sửa hạng mục · v${(product.formVersion ?? 1) + 1}`, `項目を編集 · v${(product.formVersion ?? 1) + 1}`)}</span>
                {draftForm && <span className="chip chip-yellow">{tr('File mới', '新ファイル')}: {draftForm.fileName}</span>}
              </div>
              {openOld + productSheets.filter((s) => s.status !== 'approved').length > 0 && (
                <div className="banner banner-info">
                  {tr(`${productSheets.filter((s) => s.status !== 'approved').length} phiếu đang mở giữ phiên bản cũ.`, `未完了 ${productSheets.filter((s) => s.status !== 'approved').length} 件は旧版のまま。`)}
                </div>
              )}
              <ItemEditor rows={draft} onChange={setDraft} errors={tried ? errors : {}} showConf={draft.some((r) => r.conf != null)} />
              <div className="flex items-end gap-3 mt-4 flex-wrap">
                <label className="field" style={{ flex: 1, minWidth: 280 }}>
                  <span>{tr('Nội dung thay đổi', '変更内容')}</span>
                  <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Vd: thêm hạng mục #60 theo bản vẽ rev B', '例: 図面 rev B により #60 を追加')} />
                </label>
                {tried && Object.keys(errors).length > 0 && <span style={{ color: 'var(--danger)', fontSize: 13 }}>{tr('Còn dòng chưa hợp lệ', '不正な行があります')}</span>}
                <button type="button" className="btn btn-ghost" onClick={() => { setDraft(null); setDraftForm(undefined); }}>{tr('Huỷ', 'キャンセル')}</button>
                <button type="button" className="btn btn-primary" onClick={save}>{tr('Lưu phiên bản mới', '新版として保存')}</button>
              </div>
            </div>
          ) : (
            <div className="panel overflow-hidden">
              <div className="flex items-center gap-3 p-4" style={{ borderBottom: '1px solid var(--border)' }}>
                <span className="hint">{tr(`Checksheet form v${product.formVersion ?? 1} · ${product.items.length} hạng mục`, `様式 v${product.formVersion ?? 1} · ${product.items.length} 項目`)}</span>
                {canEdit && <button type="button" className="btn btn-primary ml-auto" onClick={() => startEdit()}>{tr('Sửa hạng mục', '項目を編集')}</button>}
              </div>
              <table className="detail">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{tr('Hạng mục', '項目')}</th>
                    <th>{tr('Quy cách', '規格')}</th>
                    <th>{tr('Kiểu', '種類')}</th>
                    <th className="num">LSL</th>
                    <th className="num">USL</th>
                    <th>{tr('Đơn vị', '単位')}</th>
                    <th>{tr('Dụng cụ / phương pháp', '測定具 / 方法')}</th>
                    <th>{tr('Ô Excel', 'Excel セル')}</th>
                    <th>{tr('Hướng dẫn đo', '測定手順')}</th>
                  </tr>
                </thead>
                <tbody>
                  {product.items.map((it) => {
                    const g = guideOf(product, it, media);
                    return (
                      <tr key={it.key}>
                        <td className="numeric" style={{ color: 'var(--accent)', fontWeight: 700 }}>{it.no}</td>
                        <td>{it.name}</td>
                        <td className="numeric">{it.spec || '—'}</td>
                        <td>{it.kind === 'measure' ? <span className="chip chip-cyan">{tr('Đo số', '計測')}</span> : <span className="chip chip-gray">OK / NG</span>}</td>
                        <td className="num numeric">{it.lsl ?? '—'}</td>
                        <td className="num numeric">{it.usl ?? '—'}</td>
                        <td className="numeric">{it.unit || '—'}</td>
                        <td>{it.tool || '—'}</td>
                        <td className="numeric">{it.cell ? `${it.cell} → ${it.blockEnd ?? ''}` : <span className="muted">—</span>}</td>
                        <td>
                          {g ? <button type="button" className="link" onClick={() => setGuide(it)}>{tr(`Xem (${g.images.length} ảnh)`, `表示 (${g.images.length} 枚)`)}</button> : <span className="muted">{tr('Chưa có', 'なし')}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="panel p-4 mt-4">
            <div className="section-label mb-2">{tr('Lịch sử phiên bản checksheet form', 'チェックシート様式の版履歴')}</div>
            <table className="data-table" style={{ marginTop: 0 }}>
              <thead><tr><th>{tr('Phiên bản', '版')}</th><th>{tr('Thời gian', '日時')}</th><th>{tr('Người sửa', '更新者')}</th><th className="num">{tr('Hạng mục', '項目')}</th><th>{tr('Nội dung', '内容')}</th><th className="num">{tr('Phiếu dùng', '検査票')}</th></tr></thead>
              <tbody>
                {[...(product.formHistory ?? [])].reverse().map((h) => (
                  <tr key={h.version}>
                    <td><span className={`chip ${h.version === product.formVersion ? 'chip-cyan' : 'chip-gray'}`}>v{h.version}</span></td>
                    <td className="numeric">{fmtDateTime(h.at)}</td>
                    <td>{h.by === 'system' ? tr('Hệ thống', 'システム') : displayName(h.by)}</td>
                    <td className="num numeric">{h.items}</td>
                    <td>{h.note}</td>
                    <td className="num numeric">{productSheets.filter((s) => (s.formVersion ?? 1) === h.version).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'media' && <DrawingGuidePanel product={product} />}
      {tab === 'mold' && <MoldPanel product={product} canEdit={canEdit} />}

      {guide && <GuideModal product={product} item={guide} onClose={() => setGuide(null)} />}
    </P2Shell>
  );
}
