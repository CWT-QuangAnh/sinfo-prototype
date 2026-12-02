// Bảng sửa hạng mục kiểm tra của checksheet form (như trình sửa form của c-QMS):
// thêm / sửa / xoá / đổi thứ tự; gõ quy cách → tự tách danh nghĩa · LSL · USL (sửa tay được); kiểu đo số / OK-NG;
// ô Excel mẫu 1 → ô cuối để xuất ngược số đo. Dùng cho "Thêm mã hàng từ checksheet Excel" và "Sửa hạng mục".

import { parseSpecText } from '../../logic';
import { useTr } from '../../i18n';
import type { P2Item } from '../../types';
import type { AiItem } from '../../excel/aiReader';

export interface EditRow {
  key: string;
  no: string;
  name: string;
  spec: string;
  kind: 'measure' | 'confirm';
  nominal: string;
  lsl: string;
  usl: string;
  unit: string;
  tool: string;
  cell: string;
  blockEnd: string;
  /** Độ tin cậy % khi AI đọc (để tô dòng cần xem lại). */
  conf?: number;
  marker?: { x: number; y: number };
}

const str = (v: number | null | undefined) => (v == null ? '' : String(v));
let seq = 0;
export const newKey = () => `n${Date.now().toString(36)}${seq++}`;

export const rowsFromItems = (items: P2Item[]): EditRow[] =>
  items.map((it) => ({
    key: it.key, no: it.no, name: it.name, spec: it.spec, kind: it.kind, nominal: str(it.nominal), lsl: str(it.lsl), usl: str(it.usl),
    unit: it.unit, tool: it.tool, cell: it.cell ?? '', blockEnd: it.blockEnd ?? '', marker: it.marker,
  }));

export const rowsFromAi = (items: AiItem[]): EditRow[] =>
  items.map((it) => {
    const p = it.kind === 'measure' ? parseSpecText(it.spec) : null;
    return {
      key: newKey(), no: it.no, name: it.name, spec: it.spec, kind: it.kind,
      nominal: str(p?.nominal), lsl: str(it.lsl ?? p?.lsl), usl: str(it.usl ?? p?.usl), unit: it.kind === 'measure' ? (p?.unit ?? 'mm') : '',
      tool: it.tool, cell: it.cell, blockEnd: it.blockEnd, conf: it.confidence,
    };
  });

const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

export function itemsFromRows(rows: EditRow[]): P2Item[] {
  return rows.map((r) => ({
    key: r.key, no: r.no.trim(), name: r.name.trim(), spec: r.spec.trim(), kind: r.kind, tool: r.tool.trim(),
    nominal: r.kind === 'measure' ? num(r.nominal) : null,
    lsl: r.kind === 'measure' ? num(r.lsl) : null,
    usl: r.kind === 'measure' ? num(r.usl) : null,
    unit: r.kind === 'measure' ? r.unit.trim() : '',
    cell: r.cell.trim() || null, blockEnd: r.blockEnd.trim() || null, marker: r.marker,
  }));
}

/** Lỗi theo dòng (key → thông báo). */
export function validateRows(rows: EditRow[], tr: (vi: string, ja: string) => string): Record<string, string> {
  const err: Record<string, string> = {};
  const seen = new Map<string, number>();
  rows.forEach((r) => seen.set(r.no.trim(), (seen.get(r.no.trim()) ?? 0) + 1));
  for (const r of rows) {
    const bad = (m: string) => (err[r.key] = err[r.key] ? `${err[r.key]} · ${m}` : m);
    if (!r.name.trim()) bad(tr('thiếu tên', '名称なし'));
    if (!r.no.trim()) bad(tr('thiếu số vị trí', '位置番号なし'));
    else if ((seen.get(r.no.trim()) ?? 0) > 1) bad(tr('trùng số vị trí', '位置番号が重複'));
    if (r.kind === 'measure') {
      const lo = num(r.lsl);
      const hi = num(r.usl);
      if (lo == null && hi == null) bad(tr('hạng mục đo cần LSL hoặc USL', '計測項目は LSL か USL が必要'));
      if ((lo != null && Number.isNaN(lo)) || (hi != null && Number.isNaN(hi))) bad(tr('LSL / USL phải là số', 'LSL / USL は数値'));
      else if (lo != null && hi != null && lo >= hi) bad(tr('LSL phải nhỏ hơn USL', 'LSL < USL'));
    }
    if (r.cell.trim() && !/^[A-Z]{1,3}\d{1,5}$/i.test(r.cell.trim())) bad(tr('ô Excel dạng AK14', 'セルは AK14 形式'));
  }
  return err;
}

export default function ItemEditor({ rows, onChange, errors, showConf }: { rows: EditRow[]; onChange: (rows: EditRow[]) => void; errors: Record<string, string>; showConf?: boolean }) {
  const tr = useTr();
  const set = (key: string, patch: Partial<EditRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const onSpec = (r: EditRow, spec: string) => {
    const p = r.kind === 'measure' ? parseSpecText(spec) : null;
    set(r.key, p ? { spec, nominal: str(p.nominal), lsl: str(p.lsl), usl: str(p.usl), unit: r.unit || p.unit } : { spec });
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const cellInput = (r: EditRow, k: keyof EditRow, w: number, props: Record<string, unknown> = {}) => (
    <input className="input numeric" style={{ width: w, height: 32, padding: '0 6px', fontSize: 12.5 }} value={String(r[k] ?? '')} onChange={(e) => set(r.key, { [k]: e.target.value } as Partial<EditRow>)} {...props} />
  );

  return (
    <div>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table" style={{ marginTop: 0 }}>
          <thead>
            <tr>
              <th />
              <th>{tr('Vị trí', '位置')}</th>
              <th>{tr('Tên hạng mục', '項目名')}</th>
              <th>{tr('Quy cách', '規格')}</th>
              <th>{tr('Kiểu', '種類')}</th>
              <th>{tr('Danh nghĩa', '基準')}</th>
              <th>LSL</th>
              <th>USL</th>
              <th>{tr('Đơn vị', '単位')}</th>
              <th>{tr('Dụng cụ', '測定具')}</th>
              <th>{tr('Ô Excel mẫu 1 → cuối', 'Excel セル')}</th>
              {showConf && <th className="num">%</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const measure = r.kind === 'measure';
              const low = showConf && r.conf != null && r.conf < 80;
              return (
                <tr key={r.key} style={{ background: errors[r.key] ? 'rgba(239,68,68,0.08)' : low ? 'rgba(251,146,60,0.08)' : undefined }}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="act-btn" style={{ width: 22, height: 22 }} onClick={() => move(i, -1)} disabled={i === 0} title={tr('Lên', '上へ')}>↑</button>
                    <button type="button" className="act-btn" style={{ width: 22, height: 22, marginLeft: 2 }} onClick={() => move(i, 1)} disabled={i === rows.length - 1} title={tr('Xuống', '下へ')}>↓</button>
                  </td>
                  <td>{cellInput(r, 'no', 52)}</td>
                  <td>
                    {cellInput(r, 'name', 170, { style: { width: 170, height: 32, padding: '0 6px', fontSize: 12.5, fontFamily: 'inherit' } })}
                    {errors[r.key] && <div style={{ color: 'var(--danger)', fontSize: 11 }}>{errors[r.key]}</div>}
                  </td>
                  <td>
                    <input className="input numeric" style={{ width: 150, height: 32, padding: '0 6px', fontSize: 12.5 }} value={r.spec} placeholder={measure ? '11.2 ±0.03' : tr('Không bavia, nứt…', 'バリ・割れなし…')} onChange={(e) => onSpec(r, e.target.value)} />
                  </td>
                  <td>
                    <select className="select" style={{ width: 92, height: 32, fontSize: 12.5, padding: '0 6px' }} value={r.kind} onChange={(e) => set(r.key, { kind: e.target.value as EditRow['kind'] })}>
                      <option value="measure">{tr('Đo số', '計測')}</option>
                      <option value="confirm">OK / NG</option>
                    </select>
                  </td>
                  <td>{measure ? cellInput(r, 'nominal', 72) : <span className="muted">—</span>}</td>
                  <td>{measure ? cellInput(r, 'lsl', 72) : <span className="muted">—</span>}</td>
                  <td>{measure ? cellInput(r, 'usl', 72) : <span className="muted">—</span>}</td>
                  <td>{measure ? cellInput(r, 'unit', 48) : <span className="muted">—</span>}</td>
                  <td>{cellInput(r, 'tool', 96, { style: { width: 96, height: 32, padding: '0 6px', fontSize: 12.5, fontFamily: 'inherit' } })}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{cellInput(r, 'cell', 58, { placeholder: 'G30' })} → {cellInput(r, 'blockEnd', 58, { placeholder: 'G49' })}</td>
                  {showConf && <td className={`num numeric ${low ? 'val-warn' : ''}`}>{r.conf ?? '—'}</td>}
                  <td>
                    <button type="button" className="act-btn" style={{ width: 26, height: 26 }} title={tr('Xoá hạng mục', '項目を削除')} onClick={() => onChange(rows.filter((x) => x.key !== r.key))}>✕</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        className="btn btn-ghost mt-2"
        onClick={() => onChange([...rows, { key: newKey(), no: String(rows.length + 1), name: '', spec: '', kind: 'measure', nominal: '', lsl: '', usl: '', unit: 'mm', tool: '', cell: '', blockEnd: '' }])}
      >
        + {tr('Thêm hạng mục', '項目を追加')}
      </button>
    </div>
  );
}
