// Checksheet form của 1 mã hàng — như c-QMS (Master data → Mã hàng → Checksheet form):
// file Excel của khách + hạng mục → ô ghi số (ô mẫu 1 → ô cuối, chiều chạy). "Import checksheet (AI)" đọc một file
// Excel khác để xem gợi ý hạng mục / ô; bản demo không thay form đang dùng.

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../../components/bits';
import { SheetGrid, type CellMark } from '../../components/SheetGrid';
import { templateOf } from '../../data/catalog';
import { cellsOf } from '../../excel/checksheetExport';
import { readWorkbookSheets, type IWorkbookSheet } from '../../excel/workbookReader';
import { AiReadError, readChecksheet, type AiReading } from '../../excel/aiReader';
import { useTr } from '../../i18n';
import type { P2Product, ProductForm } from '../../types';
import { rowsFromAi, type EditRow } from './ItemEditor';

type Upload = { fileName: string; url: string; sheets: IWorkbookSheet[]; reading: AiReading | null; error: string | null };

/** `onApply`: dùng kết quả AI đọc file mới để sửa hạng mục (lưu thành phiên bản form mới) — Manager / Admin. */
export default function ChecksheetFormPanel({ product, onApply }: { product: P2Product; onApply?: (rows: EditRow[], form: ProductForm) => void }) {
  const tr = useTr();
  const [upload, setUpload] = useState<Upload | null>(null);
  const [sheet, setSheet] = useState<IWorkbookSheet | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeItem, setActiveItem] = useState(0);
  const [zoom, setZoom] = useState(0.8);
  const fileRef = useRef<HTMLInputElement>(null);
  const tpl = templateOf(product);
  const cells = cellsOf(product);

  // File mẫu thật của khách đang gắn với mã.
  useEffect(() => {
    if (upload || !tpl) return;
    let cancelled = false;
    setLoading(true);
    setSheet(null);
    fetch(tpl.file)
      .then((r) => r.blob())
      .then((b) => readWorkbookSheets(b, cells?.sheet ?? null))
      .then((list) => !cancelled && setSheet(list[0] ?? null))
      .catch(() => !cancelled && toast(tr('Không mở được file mẫu', 'テンプレートを開けません'), true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ đọc lại khi đổi mã / bỏ file vừa đọc
  }, [product.id, upload]);

  const onUpload = async (file?: File) => {
    if (!file) return;
    setLoading(true);
    try {
      const list = await readWorkbookSheets(file);
      let reading: AiReading | null = null;
      let error: string | null = null;
      try {
        reading = await readChecksheet(file);
      } catch (e) {
        error = e instanceof AiReadError
          ? tr('Chưa nhận ra bố cục của file này (bản demo nhận được báo cáo nhập kho IQC và phiếu xuất hàng Brother). Khai báo ô ghi số bằng tay.', 'この様式は認識できません (デモは IQC 受入報告書と Brother 出荷検査のみ対応)。手動で設定してください。')
          : tr('Không đọc được file', 'ファイルを読めません');
      }
      setUpload({ fileName: file.name, url: URL.createObjectURL(file), sheets: list, reading, error });
      setSheet((reading ? list.find((s) => s.name === reading!.sheetName) : undefined) ?? list[0] ?? null);
      setActiveItem(0);
    } catch {
      toast(tr('Không đọc được file Excel (.xlsx / .xlsm)', 'Excel (.xlsx / .xlsm) を読めません'), true);
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const rows = useMemo(() => {
    if (upload?.reading) return upload.reading.items.map((it) => ({ no: it.no, name: it.name, spec: it.spec, cell: it.cell, end: it.blockEnd, dir: it.direction, conf: it.confidence as number | null }));
    if (upload) return [];
    return product.items.map((it, i) => ({ no: it.no, name: it.name, spec: it.spec, cell: cells?.items[i]?.cell ?? null, end: cells?.items[i]?.blockEnd ?? null, dir: cells?.direction ?? null, conf: null as number | null }));
  }, [upload, product, cells]);

  // So kết quả đọc với form đang dùng: hạng mục trùng số vị trí.
  const matched = upload?.reading ? upload.reading.items.filter((r) => product.items.some((it) => it.no === r.no)).length : 0;

  const marks: CellMark[] = rows
    .map((r, i) => (r.cell ? { from: r.cell, to: r.end ?? r.cell, label: `#${r.no}`, active: i === activeItem, tone: 'item' as const } : null))
    .filter((m): m is NonNullable<typeof m> => !!m);

  if (!tpl) {
    return (
      <div className="panel p-5">
        <div className="empty-state">{tr('Mã này chưa có file checksheet Excel của khách.', 'この品番には顧客のチェックシート Excel がありません。')}</div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[400px_1fr] gap-4">
      <div className="flex flex-col gap-4">
        <div className="panel p-4">
          <div className="section-label mb-2">{tr('File checksheet của khách', '顧客チェックシート')}</div>
          {!upload ? (
            <>
              <div style={{ fontSize: 13 }}><b>{tpl.fileName}</b></div>
              <div className="hint">{tr('Sheet', 'シート')} {cells?.sheet ?? '—'} · {product.items.length} {tr('hạng mục', '項目')} · {cells?.direction === 'vertical' ? tr('mẫu chạy dọc', 'サンプル縦方向') : cells?.direction === 'horizontal' ? tr('mẫu chạy ngang', 'サンプル横方向') : tr('chưa gắn ô ghi số', '記入セル未設定')}</div>
            </>
          ) : (
            <div className="p-2" style={{ border: '1px solid var(--accent)', borderRadius: 8, background: 'rgba(56,189,248,0.08)' }}>
              <div className="flex items-center gap-2"><span className="chip chip-yellow">{tr('File vừa đọc (AI)', 'AI 読込ファイル')}</span><b style={{ fontSize: 13 }}>{upload.fileName}</b></div>
              {upload.reading && (
                <div className="hint mt-1">
                  {upload.reading.layout === 'iqc' ? tr('Báo cáo nhập kho IQC', 'IQC 受入報告書') : tr('Phiếu kiểm tra xuất hàng Brother', 'Brother 出荷検査')} · {upload.reading.items.length} {tr('hạng mục', '項目')} ·{' '}
                  {tr(`khớp ${matched}/${product.items.length}`, `一致 ${matched}/${product.items.length}`)}
                </div>
              )}
              <div className="flex gap-2 mt-2 flex-wrap">
                <button type="button" className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setUpload(null)}>{tr('Quay lại form đang dùng', '現行様式に戻る')}</button>
                {onApply && upload.reading && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() =>
                      onApply(rowsFromAi(upload.reading!.items), {
                        file: upload.url,
                        fileName: upload.fileName,
                        sheet: upload.reading!.sheetName,
                        direction: upload.reading!.direction,
                        header: upload.reading!.exportHeader,
                      })
                    }
                  >
                    {tr('Dùng file này: sửa hạng mục → phiên bản mới', 'このファイルで項目を編集 → 新版')}
                  </button>
                )}
              </div>
            </div>
          )}
          <input ref={fileRef} type="file" accept=".xlsx,.xlsm" hidden onChange={(e) => onUpload(e.target.files?.[0])} />
          <button type="button" className="btn btn-primary mt-3" onClick={() => fileRef.current?.click()}>{tr('Import checksheet của khách (AI)', '顧客チェックシートを取込 (AI)')}</button>
        </div>

        <div className="panel p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="section-label">{tr('Hạng mục → ô ghi số', '項目 → 記入セル')}</span>
            {upload?.reading && <span className="chip chip-cyan">{tr('Gợi ý, cần xác nhận', '提案 — 要確認')}</span>}
          </div>
          {upload?.error && <div className="banner banner-warn">{upload.error}</div>}
          {upload?.reading && upload.reading.header.length > 0 && (
            <div className="hint mb-2">{tr('Thông tin chung', 'ヘッダー')}: {upload.reading.header.map((h) => `${h.label} = ${h.value || '—'} (${h.cell})`).join(' · ')}</div>
          )}
          <div style={{ maxHeight: 440, overflow: 'auto' }}>
            <table className="data-table" style={{ marginTop: 0 }}>
              <thead><tr><th>#</th><th>{tr('Hạng mục', '項目')}</th><th>{tr('Ô mẫu 1 → cuối', 'セル')}</th>{upload?.reading && <th className="num">%</th>}</tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} style={{ cursor: 'pointer', background: i === activeItem ? 'rgba(56,189,248,0.08)' : undefined }} onClick={() => setActiveItem(i)}>
                    <td className="numeric">{r.no}</td>
                    <td>{r.name}<div className="hint numeric">{r.spec}</div></td>
                    <td className="numeric">{r.cell ? `${r.cell} → ${r.end ?? ''}` : <span className="muted">—</span>}</td>
                    {upload?.reading && <td className={`num numeric ${r.conf != null && r.conf < 80 ? 'val-warn' : ''}`}>{r.conf}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="panel p-3" style={{ minWidth: 0 }}>
        <div className="flex items-center gap-2 mb-2 px-1">
          <span className="section-label">{tr('File Excel', 'Excel ファイル')}</span>
          <span className="hint">{sheet?.name}</span>
          {upload && upload.sheets.length > 1 && (
            <select className="select" style={{ width: 220 }} value={sheet?.name} onChange={(e) => setSheet(upload.sheets.find((s) => s.name === e.target.value) ?? null)}>
              {upload.sheets.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
            </select>
          )}
          <div className="ml-auto flex gap-1">
            {[0.6, 0.8, 1].map((z) => (
              <button key={z} type="button" className={`tab ${zoom === z ? 'active' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setZoom(z)}>{Math.round(z * 100)}%</button>
            ))}
          </div>
        </div>
        <div style={{ overflow: 'auto', height: 'calc(100vh - 330px)', borderRadius: 8, background: '#fff' }}>
          {loading && <div className="empty-state">{tr('Đang đọc file Excel…', 'Excel 読込中…')}</div>}
          {!loading && sheet && <SheetGrid sheet={sheet} marks={marks} zoom={zoom} />}
        </div>
      </div>
    </div>
  );
}
