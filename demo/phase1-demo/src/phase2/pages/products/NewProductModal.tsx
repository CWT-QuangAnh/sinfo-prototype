// Thêm mã hàng từ checksheet Excel của khách (như c-QMS: Thêm mã hàng → Import checksheet của khách):
//   1. Chọn file Excel → AI đọc thông tin mã + bảng hạng mục (vị trí, quy cách, dụng cụ, ô ghi số).
//   2. Xem lại / sửa: thông tin mã + bảng hạng mục (dòng độ tin cậy thấp tô cam).
//   3. Tạo mã hàng + checksheet form v1 → tạo phiếu, đo theo đúng hạng mục, xuất ngược ra chính file này.
// Bản demo: nhận được báo cáo nhập kho IQC (mẫu chung SMTV) và phiếu xuất hàng Brother; mã mới giữ trong trình duyệt.

import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ModalShell from '@/components/common/ModalShell';
import { CUSTOMERS, SUPPLIERS } from '@/mock/data/master';
import { useAuthStore } from '@/store/auth';
import { PRODUCTS, useCatalog } from '../../data/catalog';
import { AiReadError, readChecksheet, type AiReading } from '../../excel/aiReader';
import { Req, toast } from '../../components/bits';
import { useTr } from '../../i18n';
import type { InspType, P2Product } from '../../types';
import ItemEditor, { itemsFromRows, rowsFromAi, validateRows, type EditRow } from './ItemEditor';

export default function NewProductModal({ onClose }: { onClose: () => void }) {
  const tr = useTr();
  const navigate = useNavigate();
  const addProduct = useCatalog((s) => s.addProduct);
  const user = useAuthStore((s) => s.user);
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  const [ai, setAi] = useState<AiReading | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [type, setType] = useState<InspType>('IQC');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [partner, setPartner] = useState('');
  const [model, setModel] = useState('');
  const [customerPartNo, setCustomerPartNo] = useState('');
  const [formNo, setFormNo] = useState('');
  const [samples, setSamples] = useState('5');
  const [rows, setRows] = useState<EditRow[]>([]);
  const [tried, setTried] = useState(false);

  const onFile = async (f?: File) => {
    if (!f) return;
    setReading(true);
    setAiError(null);
    const url = URL.createObjectURL(f);
    setFile({ url, name: f.name });
    try {
      const r = await readChecksheet(f);
      setAi(r);
      setType(r.layout === 'iqc' ? 'IQC' : 'OQC');
      setCode(r.fields.code);
      setName(r.fields.name);
      setPartner(r.fields.partner || (r.layout === 'oqc' ? 'BROTHER' : ''));
      setModel(r.fields.model);
      setCustomerPartNo(r.fields.customerPartNo);
      setFormNo(r.layout === 'iqc' ? 'F01-Q-QC-PR-005' : '');
      setRows(rowsFromAi(r.items));
    } catch (e) {
      setAi(null);
      setRows([]);
      setAiError(
        e instanceof AiReadError
          ? tr('AI chưa nhận ra bố cục của file này (bản demo nhận được báo cáo nhập kho IQC và phiếu xuất hàng Brother). Khai báo thông tin mã và hạng mục bằng tay bên dưới.', 'この様式は認識できません (デモは IQC 受入報告書と Brother 出荷検査のみ)。下で品番と項目を手入力してください。')
          : tr('Không đọc được file Excel (.xlsx / .xlsm).', 'Excel (.xlsx / .xlsm) を読めません。'),
      );
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const rowErrors = validateRows(rows, tr);
  const dup = PRODUCTS.some((p) => p.code.split(' · ')[0].toLowerCase() === code.trim().toLowerCase());
  const formErr: Record<string, string> = {};
  if (!code.trim()) formErr.code = tr('Bắt buộc nhập', '必須');
  else if (dup) formErr.code = tr('Mã hàng đã tồn tại', '品番が重複しています');
  if (!name.trim()) formErr.name = tr('Bắt buộc nhập', '必須');
  if (!partner.trim()) formErr.partner = tr('Bắt buộc nhập', '必須');
  if (rows.length === 0) formErr.rows = tr('Cần ít nhất 1 hạng mục', '1 項目以上必要');
  const ok = Object.keys(formErr).length === 0 && Object.keys(rowErrors).length === 0;
  const fe = (k: string) => (tried && formErr[k] ? <span style={{ color: 'var(--danger)', fontSize: 12 }}>{formErr[k]}</span> : null);

  const create = () => {
    setTried(true);
    if (!ok || !file) return;
    const now = new Date().toISOString();
    const items = itemsFromRows(rows);
    const p: P2Product = {
      id: `new-${Date.now().toString(36)}`,
      code: code.trim(),
      name: name.trim(),
      type,
      partnerCode: partner.trim().toUpperCase(),
      partnerName: partner.trim(),
      model: model.trim() || undefined,
      customerPartNo: customerPartNo.trim() || undefined,
      formNo: formNo.trim() || null,
      real: false,
      createdHere: true,
      items,
      phase1: { kind: 'none' },
      defaultSamples: Math.max(1, Number(samples) || 5),
      form: { file: file.url, fileName: file.name, sheet: ai?.sheetName ?? null, direction: ai?.direction ?? null, header: ai?.exportHeader ?? [] },
      formVersion: 1,
      formHistory: [{ version: 1, by: user?.username ?? '', at: now, note: ai ? 'Tạo từ checksheet Excel (AI đọc)' : 'Tạo từ checksheet Excel (khai báo tay)', items: items.length }],
    };
    addProduct(p);
    toast(tr(`Đã tạo mã hàng ${p.code} · checksheet form v1 (${items.length} hạng mục)`, `品番 ${p.code} を作成 · 様式 v1 (${items.length} 項目)`));
    onClose();
    navigate(`/p2/products/${p.id}`);
  };

  const partners = type === 'IQC' ? SUPPLIERS.map((s) => s.name) : type === 'OQC' ? CUSTOMERS.map((c) => c.name) : ['Máy chèn pin', 'Máy cuốn dây', 'Máy dập Jam'];

  return (
    <ModalShell onClose={onClose} labelledBy="p2-newprod-title" maxWidth={1400}>
      <div className="flex items-center justify-between mb-3">
        <h2 id="p2-newprod-title" className="text-lg font-bold" style={{ color: 'var(--accent-2)' }}>{tr('Thêm mã hàng từ checksheet Excel', 'チェックシート Excel から品番を追加')}</h2>
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Đóng', '閉じる')}</button>
      </div>

      <input ref={fileRef} type="file" accept=".xlsx,.xlsm" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      {!file ? (
        <div className="dropzone" style={{ padding: '48px 20px' }} onClick={() => fileRef.current?.click()} role="button">
          <div style={{ fontSize: 15, color: 'var(--text)', fontWeight: 600 }}>{tr('Bấm để chọn file checksheet Excel của khách (.xlsx / .xlsm)', 'クリックして顧客チェックシート Excel (.xlsx / .xlsm) を選択')}</div>
        </div>
      ) : reading ? (
        <div className="empty-state">{tr('AI đang đọc file…', 'AI 読込中…')}</div>
      ) : (
        <>
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <span className="chip chip-green">✓ {file.name}</span>
            {ai && (
              <span className="hint">
                {ai.sheetName} · {ai.items.length} {tr('hạng mục', '項目')}
              </span>
            )}
            <button type="button" className="btn btn-ghost ml-auto" onClick={() => fileRef.current?.click()}>{tr('Chọn file khác', '別のファイル')}</button>
          </div>
          {aiError && <div className="banner banner-warn">{aiError}</div>}

          <div className="card" style={{ padding: '12px 16px' }}>
            <div className="section-label mb-2">{tr('Thông tin mã hàng', '品番情報')}</div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <label className="field">
                <span>{tr('Loại kiểm tra', '検査種別')}<Req /></span>
                <select className="select" value={type} onChange={(e) => setType(e.target.value as InspType)}>
                  <option value="IQC">IQC</option>
                  <option value="IPQC">IPQC</option>
                  <option value="OQC">OQC</option>
                </select>
              </label>
              <label className="field"><span>{tr('Mã hàng (mã bản vẽ)', '品番 (図番)')}<Req /></span><input className="input numeric" value={code} onChange={(e) => setCode(e.target.value)} />{fe('code')}</label>
              <label className="field md:col-span-2"><span>{tr('Tên hàng', '品名')}<Req /></span><input className="input" value={name} onChange={(e) => setName(e.target.value)} />{fe('name')}</label>
              <label className="field">
                <span>{type === 'IQC' ? tr('NCC', '仕入先') : type === 'OQC' ? tr('Khách hàng', '顧客') : tr('Công đoạn', '工程')}<Req /></span>
                <input className="input" list="p2-partners" value={partner} onChange={(e) => setPartner(e.target.value)} />
                <datalist id="p2-partners">{partners.map((p) => <option key={p} value={p} />)}</datalist>
                {fe('partner')}
              </label>
              <label className="field"><span>Model</span><input className="input" value={model} onChange={(e) => setModel(e.target.value)} /></label>
              <label className="field"><span>{tr('Mã của khách', '客先品番')}</span><input className="input numeric" value={customerPartNo} onChange={(e) => setCustomerPartNo(e.target.value)} /></label>
              <label className="field"><span>{tr('Số form', '様式番号')}</span><input className="input numeric" value={formNo} onChange={(e) => setFormNo(e.target.value)} /></label>
              {type !== 'IQC' && (
                <label className="field"><span>{tr('Số mẫu mặc định', '既定サンプル数')}</span><input className="input numeric" type="number" min={1} value={samples} onChange={(e) => setSamples(e.target.value)} /></label>
              )}
            </div>
          </div>

          <div className="card" style={{ padding: '12px 16px' }}>
            <div className="flex items-center gap-2 mb-2">
              <span className="section-label">{tr('Hạng mục kiểm tra', '検査項目')} · {rows.length}</span>
              {ai && <span className="hint">{tr('Cam = độ tin cậy < 80%', '橙 = 信頼度 80% 未満')}</span>}
              {tried && formErr.rows && <span style={{ color: 'var(--danger)', fontSize: 12 }}>{formErr.rows}</span>}
            </div>
            <ItemEditor rows={rows} onChange={setRows} errors={tried ? rowErrors : {}} showConf={!!ai} />
          </div>

          <div className="flex justify-end gap-2 items-center">
            {tried && !ok && <span style={{ color: 'var(--danger)', fontSize: 13 }}>{tr('Còn ô chưa hợp lệ', '未入力 / 不正な項目があります')}</span>}
            <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Huỷ', 'キャンセル')}</button>
            <button type="button" className="btn btn-primary" onClick={create}>{tr('Tạo mã hàng & checksheet form', '品番とチェックシート様式を作成')}</button>
          </div>
        </>
      )}
    </ModalShell>
  );
}
