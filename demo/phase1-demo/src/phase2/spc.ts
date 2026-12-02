// ─── Phase 2 — dữ liệu SPC của 1 hạng mục ────────────────────────────────────
//
// Mỗi nhóm con = 1 lô: lô Phase 1 (mock, cùng số liệu màn Phase 1 đang hiện) + phiếu Phase 2 đã đo.
// Phiếu Phase 2 đã duyệt cũng đã thành lô Phase 1 → chỉ lấy phiếu chưa duyệt để không đếm 2 lần.

import { componentLots, lotHeader, lotMeasures } from '@/mock/data/iqcDetail';
import { dimSamples, oqcLotNo, oqcLotsBetween } from '@/mock/data/oqcDetail';
import { ipqcItems, ipqcLotsBetween, skuOfLot } from '@/mock/data/ipqcDetail';
import { OQC_PRODUCTS } from '@/mock/data/master';
import REAL from './data/real.json';
import { numbersOf } from './logic';
import type { P2Item, P2Product, P2Sheet } from './types';

export interface Subgroup {
  key: string;
  label: string;
  date: string;
  values: number[];
  source: 'p1' | 'p2';
  link: string;
  nccMean?: number;
}

export function historyOf(p: P2Product, item: P2Item, sheets: P2Sheet[], limit: number): Subgroup[] {
  const out: Subgroup[] = [];
  const ph = p.phase1;
  if (ph.kind === 'iqc') {
    for (const lot of componentLots(ph.componentId, limit)) {
      const m = lotMeasures(lot).find((d) => d.dim.code === item.no);
      if (!m) continue;
      out.push({ key: `p1-${lot.id}`, label: lotHeader(lot).lotLabel.split(',')[0], date: lot.date, values: m.samples.map((s) => s.value), source: 'p1', link: `/iqc/phieu/${lot.id}` });
    }
  } else if (ph.kind === 'oqc') {
    const prod = OQC_PRODUCTS.find((x) => x.id === ph.productId)!;
    const oi = prod.items.find((x) => String(x.seq) === item.key);
    if (oi?.dim) {
      for (const lot of oqcLotsBetween()) {
        if (lot.productId !== ph.productId) continue;
        out.push({ key: `p1-${lot.id}`, label: oqcLotNo(lot), date: lot.date, values: dimSamples(lot, oi), source: 'p1', link: `/oqc/phieu/${lot.id}` });
        if (out.length >= limit) break;
      }
    }
  } else if (ph.kind === 'ipqc') {
    for (const lot of ipqcLotsBetween()) {
      if (lot.machine !== ph.machine) continue;
      const sku = skuOfLot(lot);
      if (sku.sku !== ph.sku || sku.model !== ph.model) continue;
      const it = ipqcItems(lot).find((x) => String(x.ordinal) === item.key);
      if (!it || it.type !== 'dim') continue;
      out.push({ key: `p1-${lot.id}`, label: `${lot.date.slice(5)} ${lot.shift}`, date: lot.date, values: it.readings, source: 'p1', link: `/ipqc/phieu/${lot.id}` });
      if (out.length >= limit) break;
    }
  }
  const mine = sheets
    .filter((s) => s.productId === p.id && s.status !== 'approved' && s.status !== 'waiting')
    .map((s): Subgroup | null => {
      const values = numbersOf(s.values[item.key]);
      if (values.length < 2) return null;
      const nv = s.ncc?.points[item.no];
      return {
        key: `p2-${s.id}`,
        label: s.code.replace(/^PKT-/, ''),
        date: (s.completedAt ?? s.createdAt).slice(0, 10),
        values,
        source: 'p2',
        link: `/p2/sheets/${s.id}`,
        nccMean: nv?.length ? nv.reduce((a, b) => a + b, 0) / nv.length : undefined,
      };
    })
    .filter((x): x is Subgroup => !!x);
  // Phiếu đã duyệt (đã thành lô Phase 1) mang số NCC → gắn vào nhóm con Phase 1 tương ứng.
  for (const s of sheets) {
    if (s.productId !== p.id || !s.phase1LotId || !s.ncc) continue;
    const g = out.find((x) => x.key === `p1-${s.phase1LotId}`);
    const nv = s.ncc.points[item.no];
    if (g && nv?.length) g.nccMean = nv.reduce((a, b) => a + b, 0) / nv.length;
  }
  return [...out.reverse(), ...mine].sort((a, b) => a.date.localeCompare(b.date));
}

/** Mốc thay đổi thiết kế (設計変更管理 SMTV) + tài liệu 4M "thiết kế" gắn trên phiếu Phase 2. */
export function designMarks(p: P2Product, sheets: P2Sheet[]): { date: string; label: string }[] {
  const code = p.code.split(' · ')[0];
  const fromLog = (REAL.designChanges as { ref: string; parts: string[]; rev: string; issued: string | null; requested: string | null }[])
    .filter((c) => c.parts.includes(code) && (c.issued ?? c.requested))
    .map((c) => ({ date: (c.issued ?? c.requested)!, label: `${c.ref} · rev ${c.rev}` }));
  const fromSheets = sheets
    .filter((s) => s.productId === p.id)
    .flatMap((s) => s.docs4m.filter((d) => d.category === 'design').map((d) => ({ date: d.at.slice(0, 10), label: d.ref ?? d.title })));
  return [...fromLog, ...fromSheets];
}

// ─── Hằng số biểu đồ kiểm soát ───────────────────────────────────────────────

const A2 = [0, 0, 1.88, 1.023, 0.729, 0.577, 0.483, 0.419, 0.373, 0.337, 0.308, 0.285, 0.266, 0.249, 0.235, 0.223, 0.212, 0.203, 0.194, 0.187, 0.18, 0.173, 0.167, 0.162, 0.157, 0.153];
const D3 = [0, 0, 0, 0, 0, 0, 0, 0.076, 0.136, 0.184, 0.223, 0.256, 0.283, 0.307, 0.328, 0.347, 0.363, 0.378, 0.391, 0.403, 0.415, 0.425, 0.434, 0.443, 0.451, 0.459];
const D4 = [0, 0, 3.267, 2.574, 2.282, 2.114, 2.004, 1.924, 1.864, 1.816, 1.777, 1.744, 1.717, 1.693, 1.672, 1.653, 1.637, 1.622, 1.608, 1.597, 1.585, 1.575, 1.566, 1.557, 1.548, 1.541];
const A3 = [0, 0, 2.659, 1.954, 1.628, 1.427, 1.287, 1.182, 1.099, 1.032, 0.975, 0.927, 0.886, 0.85, 0.817, 0.789, 0.763, 0.739, 0.718, 0.698, 0.68, 0.663, 0.647, 0.633, 0.619, 0.606];
const B3 = [0, 0, 0, 0, 0, 0, 0.03, 0.118, 0.185, 0.239, 0.284, 0.321, 0.354, 0.382, 0.406, 0.428, 0.448, 0.466, 0.482, 0.497, 0.51, 0.523, 0.534, 0.545, 0.555, 0.565];
const B4 = [0, 0, 3.267, 2.568, 2.266, 2.089, 1.97, 1.882, 1.815, 1.761, 1.716, 1.679, 1.646, 1.618, 1.594, 1.572, 1.552, 1.534, 1.518, 1.503, 1.49, 1.477, 1.466, 1.455, 1.445, 1.435];

export type ChartMode = 'xr' | 'xs';

export function controlLimits(groups: Subgroup[], mode: ChartMode) {
  const means = groups.map((g) => g.values.reduce((a, b) => a + b, 0) / g.values.length);
  const disp = groups.map((g) => {
    if (mode === 'xr') return Math.max(...g.values) - Math.min(...g.values);
    const m = g.values.reduce((a, b) => a + b, 0) / g.values.length;
    return g.values.length > 1 ? Math.sqrt(g.values.reduce((a, b) => a + (b - m) ** 2, 0) / (g.values.length - 1)) : 0;
  });
  const n = Math.min(25, Math.max(2, Math.round(groups.reduce((a, g) => a + g.values.length, 0) / Math.max(1, groups.length))));
  const xbb = means.reduce((a, b) => a + b, 0) / Math.max(1, means.length);
  const dbar = disp.reduce((a, b) => a + b, 0) / Math.max(1, disp.length);
  const a = mode === 'xr' ? A2[n] : A3[n];
  return {
    n,
    means,
    disp,
    xbb,
    dbar,
    ucl: xbb + a * dbar,
    lcl: xbb - a * dbar,
    ducl: dbar * (mode === 'xr' ? D4[n] : B4[n]),
    dlcl: dbar * (mode === 'xr' ? D3[n] : B3[n]),
  };
}

// ─── TB NCC ⇄ TB nội bộ qua các lô (mục 3, nhiều lô) ─────────────────────────
// NCC: file DIMENSION DATA thật của SUNPLA (real.json, gom theo ngày sản xuất, bỏ file trùng tên) + file NCC nhập
// ở phiếu Phase 2. Nội bộ: lô IQC Phase 1 cùng ngày (lô đầu tiên của ngày đó) hoặc số đo của phiếu Phase 2.

export interface NccTrendPoint {
  date: string;
  nccMean: number | null;
  nccN: number;
  ourMean: number | null;
  ourN: number;
  ourLabel: string | null;
  link: string | null;
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

export function nccTrendOf(p: P2Product, item: P2Item, sheets: P2Sheet[]): NccTrendPoint[] {
  if (p.phase1.kind !== 'iqc') return [];
  const componentId = p.phase1.componentId;
  const code = p.code;
  type Rec = { file: string; produced: string | null; points: Record<string, number[]> };
  const files = new Map<string, Rec>();
  for (const r of ((REAL.ncc as Record<string, Rec[]>)[code] ?? [])) files.set(r.file, r);
  const fromSheets = new Map<string, P2Sheet>();
  for (const s of sheets) {
    if (s.productId !== p.id || !s.ncc?.produced) continue;
    files.set(s.ncc.fileName, { file: s.ncc.fileName, produced: s.ncc.produced, points: s.ncc.points });
    fromSheets.set(s.ncc.produced, s);
  }
  const byDate = new Map<string, number[]>();
  for (const r of files.values()) {
    const vals = r.points[item.no];
    if (!r.produced || !vals?.length) continue;
    byDate.set(r.produced, [...(byDate.get(r.produced) ?? []), ...vals]);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, nv]) => {
      const sheet = fromSheets.get(date);
      let ours: number[] = [];
      let label: string | null = null;
      let link: string | null = null;
      if (sheet && sheet.status !== 'approved') {
        ours = numbersOf(sheet.values[item.key]);
        label = sheet.code;
        link = `/p2/sheets/${sheet.id}`;
      }
      if (!ours.length) {
        const lot = componentLots(componentId, 5, date, date)[0];
        const m = lot && lotMeasures(lot).find((d) => d.dim.code === item.no);
        if (lot && m) {
          ours = m.samples.map((s) => s.value);
          label = lotHeader(lot).lotLabel.split(',')[0];
          link = `/iqc/phieu/${lot.id}`;
        }
      }
      return { date, nccMean: mean(nv), nccN: nv.length, ourMean: mean(ours), ourN: ours.length, ourLabel: label, link };
    });
}
