// Data xuất hàng (mục 8) — bước cuối của luồng OQC, mở ngay trên phiếu:
//   1. Checksheet Excel: import form phiếu kiểm tra xuất hàng của khách (hạng mục + ô ghi số)
//   2. Phiếu kiểm tra: đo theo đúng form
//   3. Data xuất hàng: ghi số đo của phiếu vào chính file form đó → xem trước, xuất Excel / PDF gửi khách
// Hiện OQC chỉ có 1 form: "OQC - Phiếu kiểm tra xuất hàng MCA 15TL (Brother).xlsx".

import { useEffect, useRef, useState } from 'react';
import ModalShell from '@/components/common/ModalShell';
import { toast } from '../../components/bits';
import { SheetGrid } from '../../components/SheetGrid';
import { templateOf } from '../../data/catalog';
import { download, exportToTemplate, inputOfSheet } from '../../excel/checksheetExport';
import { readWorkbookSheets, type IWorkbookSheet } from '../../excel/workbookReader';
import { useTr } from '../../i18n';
import type { P2Product, P2Sheet } from '../../types';

export default function ShipmentModal({ product, sheet, onClose }: { product: P2Product; sheet: P2Sheet; onClose: () => void }) {
  const tr = useTr();
  const [ws, setWs] = useState<IWorkbookSheet | null>(null);
  const [zoom, setZoom] = useState(0.7);
  const gridRef = useRef<HTMLDivElement>(null);
  const input = { ...inputOfSheet(sheet), code: `XH-${product.code}-${sheet.lotNo}` };

  useEffect(() => {
    let cancelled = false;
    exportToTemplate(input, product)
      .then(({ blob, sheetName }) => readWorkbookSheets(blob, sheetName))
      .then((list) => !cancelled && setWs(list[0] ?? null))
      .catch(() => !cancelled && toast(tr('Không điền được file form', '様式ファイルに記入できません'), true));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dựng lại khi đổi phiếu / số đo
  }, [sheet, product]);

  const exportXlsx = async () => {
    try {
      const { blob } = await exportToTemplate(input, product);
      download(blob, `Data xuat hang ${product.code} ${sheet.lotNo}.xlsx`);
      toast(tr('Đã xuất Excel theo file form của khách', '顧客様式で Excel を出力しました'));
    } catch {
      toast(tr('Không xuất được file Excel', 'Excel を出力できません'), true);
    }
  };

  // In đúng bản file đã điền (SheetGrid chỉ dùng style inline) trong một cửa sổ riêng → "Lưu dưới dạng PDF".
  const exportPdf = () => {
    const el = gridRef.current?.firstElementChild as HTMLElement | null;
    const w = window.open('', '_blank');
    if (!el || !w) return;
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>Data xuat hang ${product.code} ${sheet.lotNo}</title>` +
        `<style>@page{size:A4 landscape;margin:8mm}body{margin:0}div{zoom:1}</style></head><body>${el.outerHTML.replace(/zoom: ?[\d.]+;?/, 'zoom: 0.62;')}</body></html>`,
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  return (
    <ModalShell onClose={onClose} labelledBy="p2-ship-title" maxWidth={1500}>
      <div className="flex items-center gap-3 mb-2 flex-wrap">
        <h2 id="p2-ship-title" className="text-lg font-bold" style={{ color: 'var(--accent-2)' }}>{tr('Data xuất hàng', '出荷データ')}</h2>
        <span className="hint">{templateOf(product)?.fileName} · {tr('lô', 'ロット')} {sheet.lotNo} · {sheet.qty.toLocaleString()}</span>
        <div className="ml-auto flex gap-2 items-center">
          {[0.5, 0.7, 1].map((z) => (
            <button key={z} type="button" className={`tab ${zoom === z ? 'active' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setZoom(z)}>{Math.round(z * 100)}%</button>
          ))}
          <button type="button" className="btn btn-ghost" onClick={exportXlsx}>{tr('Xuất Excel', 'Excel 出力')}</button>
          <button type="button" className="btn btn-primary" disabled={!ws} onClick={exportPdf}>{tr('Xuất PDF', 'PDF 出力')}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Đóng', '閉じる')}</button>
        </div>
      </div>
      <div ref={gridRef} style={{ overflow: 'auto', height: '62vh', background: '#fff', borderRadius: 8 }}>
        {ws ? <SheetGrid sheet={ws} marks={[]} zoom={zoom} /> : <div className="empty-state">{tr('Đang điền số vào file của khách…', '顧客ファイルへ記入中…')}</div>}
      </div>
    </ModalShell>
  );
}
