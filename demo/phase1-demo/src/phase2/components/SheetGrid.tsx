import { memo, useEffect, useRef } from 'react';
import type { IWorkbookCell, IWorkbookSheet } from '../excel/workbookReader';
import { parseAddress } from '../excel/checksheetExport';

// Vẽ lại một sheet Excel (CSS grid): tiêu đề cột / dòng, ô gộp, viền, nền, cỡ chữ, ảnh — như màn checksheet c-QMS.
// `marks` tô vùng ô (ô ghi số của hạng mục), mark `active` đậm hơn và được cuộn tới.

const HEAD_H = 22;
const HEAD_W = 44;
const MIN_COL = 22;

export interface CellMark {
  from: string;
  to?: string;
  label?: string;
  active?: boolean;
  tone?: 'item' | 'header';
}

function colLetter(c: number) {
  let s = '';
  for (let i = c + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

function cellStyle(c: IWorkbookCell): React.CSSProperties {
  const f = c.format;
  return {
    gridRow: `${c.row + 1} / span ${c.rowSpan}`,
    gridColumn: `${c.column + 2} / span ${c.columnSpan}`,
    borderTop: f?.borderTop ?? undefined,
    borderRight: f?.borderRight ?? undefined,
    borderBottom: f?.borderBottom ?? undefined,
    borderLeft: f?.borderLeft ?? undefined,
    background: f?.backgroundColor ?? undefined,
    color: f?.fontColor ?? undefined,
    fontSize: f?.fontSize ?? undefined,
    fontStyle: f?.isItalic ? 'italic' : undefined,
    textDecoration: f?.isUnderlined ? 'underline' : undefined,
    fontWeight: c.isBold ? 700 : undefined,
    whiteSpace: f?.isWrapped ? 'normal' : 'nowrap',
    overflow: 'hidden',
    display: 'flex',
    alignItems: f?.verticalAlign === 'top' ? 'flex-start' : f?.verticalAlign === 'middle' ? 'center' : 'flex-end',
    justifyContent: c.horizontalAlign === 'center' ? 'center' : c.horizontalAlign === 'right' ? 'flex-end' : 'flex-start',
    textAlign: c.horizontalAlign ?? 'left',
    padding: '0 2px',
    lineHeight: 1.15,
    zIndex: 1,
    position: 'relative',
  };
}

export const SheetGrid = memo(function SheetGrid({ sheet, marks, zoom = 1 }: { sheet: IWorkbookSheet; marks: CellMark[]; zoom?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const active = marks.find((m) => m.active);
  useEffect(() => {
    // Chỉ cuộn khung chứa sheet (không cuộn cả trang) tới ô đang chọn.
    const el = ref.current?.querySelector<HTMLElement>('[data-active="1"]');
    const box = ref.current?.parentElement;
    if (!el || !box) return;
    const r = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    box.scrollTo({
      top: box.scrollTop + r.top - b.top - (box.clientHeight - r.height) / 2,
      left: box.scrollLeft + r.left - b.left - (box.clientWidth - r.width) / 2,
      behavior: 'smooth',
    });
  }, [active?.from, active?.to]);
  const widths = sheet.columnWidths.map((w) => Math.max(MIN_COL, w));
  const heights = Array.from({ length: sheet.rowCount }, (_, i) => sheet.rowHeights[String(i + 1)] ?? sheet.defaultRowHeight ?? 20);
  return (
    <div
      ref={ref}
      style={{
        display: 'grid',
        zoom,
        gridTemplateColumns: [HEAD_W, ...widths].map((w) => `${w}px`).join(' '),
        gridTemplateRows: [HEAD_H, ...heights].map((h) => `${h}px`).join(' '),
        width: 'max-content',
        fontFamily: 'Calibri, "Segoe UI", "Noto Sans JP", Arial, sans-serif',
        fontSize: sheet.defaultFontSize || 15,
        color: '#0f172a',
        background: '#fff',
        position: 'relative',
      }}
    >
      {widths.map((_, c) => (
        <div key={`h${c}`} style={{ gridRow: 1, gridColumn: c + 2, background: '#f1f5f9', borderRight: '1px solid #e2e8f0', borderBottom: '1px solid #cbd5e1', fontSize: 11, color: '#64748b', textAlign: 'center', position: 'sticky', top: 0, zIndex: 3 }}>{colLetter(c)}</div>
      ))}
      {heights.map((_, r) => (
        <div key={`r${r}`} style={{ gridRow: r + 2, gridColumn: 1, background: '#f1f5f9', borderBottom: '1px solid #e2e8f0', borderRight: '1px solid #cbd5e1', fontSize: 10, color: '#64748b', textAlign: 'center', position: 'sticky', left: 0, zIndex: 3 }}>{r + 1}</div>
      ))}
      {marks.map((m, i) => {
        const a = parseAddress(m.from);
        const b0 = parseAddress(m.to ?? m.from);
        if (!a || !b0) return null;
        // Ô gộp: kéo vùng tô theo độ rộng / cao của ô gộp đầu và cuối.
        const first = sheet.cells.find((c) => c.row === a.row && c.column === a.col - 1);
        const last = sheet.cells.find((c) => c.row === b0.row && c.column === b0.col - 1);
        const b = {
          row: Math.max(b0.row + (last?.rowSpan ?? 1) - 1, a.row + (first?.rowSpan ?? 1) - 1),
          col: Math.max(b0.col + (last?.columnSpan ?? 1) - 1, a.col + (first?.columnSpan ?? 1) - 1),
        };
        const color = m.tone === 'header' ? '124,58,237' : '2,132,199';
        return (
          <div
            key={i}
            data-active={m.active ? '1' : undefined}
            title={m.label}
            style={{
              gridRow: `${a.row + 1} / ${b.row + 2}`,
              gridColumn: `${a.col + 1} / ${b.col + 2}`,
              background: `rgba(${color},${m.active ? 0.28 : 0.1})`,
              outline: `${m.active ? 2 : 1}px ${m.active ? 'solid' : 'dashed'} rgba(${color},0.9)`,
              outlineOffset: -1,
              zIndex: 2,
              pointerEvents: 'none',
              position: 'relative',
            }}
          >
            {m.label && <span style={{ position: 'absolute', top: 0, left: 0, fontSize: 9, fontWeight: 700, background: `rgb(${color})`, color: '#fff', padding: '0 3px', borderRadius: 3 }}>{m.label}</span>}
          </div>
        );
      })}
      {sheet.cells.map((c) => (
        <div key={`${c.row}#${c.column}`} style={cellStyle(c)} title={c.text}>{c.text}</div>
      ))}
      {sheet.images.map((img, i) => (
        <img key={i} src={img.source} alt="" style={{ position: 'absolute', left: HEAD_W + img.left, top: HEAD_H + img.top, width: img.width, height: img.height, pointerEvents: 'none', zIndex: 1 }} />
      ))}
    </div>
  );
});
