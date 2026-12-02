// ─── Mock API — Tuổi thọ khuôn: danh sách đang dùng, đã huỷ, lịch sử sử dụng ──
//
// Khuôn đang dùng = đúng bộ MOLDS của tile Wall (cùng mã / NCC / % / trạng thái), chỉ bổ sung các cột
// chi tiết. "Shot" thực chất là PCS (như backend): targetShots = PCS cap, currentShots = PCS đã nhận,
// percent = tỉ lệ (0.984 = 98.4%). Khuôn đã huỷ: 8 khuôn, mỗi khuôn có chuỗi giao hàng theo tháng.

import dayjs from 'dayjs';
import type { MoldRow, MoldStatus, MoldUsageHistory, MoldUsagePoint } from '@/api/mold/types';
import { fail, ok, paged, route } from '../core';
import { IQC_COMPONENTS, supplierById } from '../data/master';
import { hash, round, today } from '../data/seed';
import { MOLDS, MOLD_COMPS, realMoldEntries } from './wall';
import { moldStatusOf } from '@/phase2/data/moldSeed';
import { activeCavsOf, moldsNow } from '@/phase2/molds';

const MODELS = ['50TC', '35TC', '42TB', '28TA', '60TD'];
/** 'LOẠI LINH KIỆN' của sổ khuôn. */
const PART_TYPES = ['Dập', 'Nhựa', 'Dập', 'Phim'];

const statusOf = (ratio: number): MoldStatus => moldStatusOf(ratio);
const assetNo = (seed: string) => `PR-${String(10 + (hash(`asset|${seed}`) % 190)).padStart(3, '0')}`;

/** Cột "Tình trạng" (ghi chú thô) theo trạng thái. */
function activeNote(status: MoldStatus, i: number): string | null {
  if (status === 'EXPIRED') return ['Vượt tuổi thọ — chờ khuôn mới', 'Quá hạn, NCC đang làm khuôn thay thế', 'Vượt tuổi thọ — tăng tần suất kiểm IQC'][i % 3];
  if (status === 'WARN') return ['Sắp hết tuổi thọ — đã báo NCC', 'Theo dõi, lên kế hoạch làm khuôn mới', 'Đã đặt khuôn thay thế'][i % 3];
  return i % 4 === 0 ? 'Đang sử dụng' : null;
}

// ─── Khuôn đang sử dụng (khớp MOLDS của Wall) ───────────────────────────────

const FAKE_ACTIVE: MoldRow[] = MOLDS.map((m, i) => {
  // wall.ts sinh MOLDS[i] từ MOLD_COMPS[i % n] → lấy lại đúng linh kiện đó
  const comp = MOLD_COMPS[i % MOLD_COMPS.length];
  const cav = comp.cavCount || [1, 2, 4][hash(`cav|${m.moldCode}`) % 3];
  return {
    id: i + 1,
    stt: i + 1,
    drawingCode: m.moldCode,
    partName: comp.name,
    supplierName: m.supplier,
    supplierCode: m.supplierCode,
    model: MODELS[hash(`model|${m.moldCode}`) % MODELS.length],
    cavCount: cav,
    randCavText: cav >= 4 && hash(`rand|${m.moldCode}`) % 4 === 0 ? `1-${cav}` : null,
    currentShots: m.currentShots,
    targetShots: m.targetShots,
    percent: m.percent,
    status: m.status,
    statusText: activeNote(m.status, i),
    assetNo: assetNo(m.moldCode),
    partType: PART_TYPES[hash(`type|${m.moldCode}`) % PART_TYPES.length],
  };
});

/** Khuôn thật (SUNPLA) đứng đầu: số shot tự cộng từ phiếu IQC CWT-CQMS đã duyệt, đọc lại mỗi lần gọi. */
function realActive(): MoldRow[] {
  const entries = realMoldEntries();
  return moldsNow().map((m, k) => {
    const e = entries[k];
    const comp = IQC_COMPONENTS.find((c) => c.code === m.partCode);
    const lo = Math.min(...m.cavs);
    const hi = Math.max(...m.cavs);
    const stopped = m.stoppedCavs.length ? `CAV ngừng ${m.stoppedCavs.map((c) => '#' + c).join(', ')} (${activeCavsOf(m).length}/${m.cavs.length} CAV chạy). ` : '';
    return {
      id: m.id,
      stt: k + 1,
      drawingCode: m.moldCode,
      partName: comp?.name ?? null,
      supplierName: e.supplier,
      supplierCode: e.supplierCode,
      model: m.model,
      cavCount: m.cavs.length,
      randCavText: lo === hi ? String(lo) : `${lo}-${hi}`,
      currentShots: e.currentShots,
      targetShots: e.targetShots,
      percent: e.percent,
      status: e.status,
      statusText: `${stopped}Tự cộng từ CWT-CQMS (${m.log.length} lô)${m.simulated ? ' · shot đầu kỳ giả lập' : ''}`,
      assetNo: m.assetNo,
      partType: m.partType,
    };
  });
}

route('GET', '/molds', ({ query }) => {
  const real = realActive();
  const rows = [...real, ...FAKE_ACTIVE.map((r, i) => ({ ...r, stt: real.length + i + 1 }))];
  return paged(rows, query, 20);
});

// ─── Khuôn đã huỷ / dừng sử dụng ────────────────────────────────────────────

type Retired = MoldUsageHistory & { stt: number; randCavText: string | null; partType: string | null };

const REASONS = [
  'Huỷ — hết tuổi thọ khuôn',
  'Dừng SD — thay đổi thiết kế',
  'Huỷ — vượt tuổi thọ, khuôn mới đã nghiệm thu',
  'Dừng SD — chuyển NCC',
  'Huỷ — nứt lòng khuôn',
  'Dừng SD — ngừng sản xuất model',
  'Huỷ — hết tuổi thọ khuôn',
  'Dừng SD — gộp khuôn nhiều cav',
];
/** Tỉ lệ sử dụng cuối cùng khi huỷ (có khuôn > 100%). */
const FINAL_RATIO = [1.08, 0.62, 1.21, 0.47, 0.88, 0.35, 1.02, 0.74];

function usagePoints(id: number, pcsCap: number, final: number, start: dayjs.Dayjs, months: number, annual: boolean): MoldUsagePoint[] {
  const total = Math.round(pcsCap * final);
  // Trọng số mỗi tháng → chia tổng PCS theo tháng; tích luỹ ra cumulativeRatio
  const w = Array.from({ length: months }, (_, k) => 0.6 + (hash(`${k}|w|mold|${id}`) % 80) / 100);
  const annualShare = annual ? 0.3 : 0;
  const sumW = w.reduce((s, x) => s + x, 0);
  const pts: MoldUsagePoint[] = [];
  let acc = 0;
  if (annual) {
    // Cột năm FY2016 (month = null) — số liệu gộp trước khi theo dõi theo tháng
    acc = Math.round(total * annualShare);
    pts.push({ year: 2016, month: null, deliveredPcs: acc, cumulativeRatio: round(acc / pcsCap, 4) });
  }
  w.forEach((x, k) => {
    const d = start.add(k, 'month');
    const pcs = k === months - 1 ? total - acc : Math.round((total * (1 - annualShare) * x) / sumW);
    acc += pcs;
    pts.push({ year: d.year(), month: d.month() + 1, deliveredPcs: pcs, cumulativeRatio: round(acc / pcsCap, 4) });
  });
  return pts;
}

const RETIRED: Retired[] = FINAL_RATIO.map((final, k) => {
  const comp = IQC_COMPONENTS[(k * 5 + 3) % IQC_COMPONENTS.length];
  const sup = supplierById(comp.supplierId);
  const id = 501 + k;
  const cav = comp.cavCount || 2;
  const shotsCap = [150_000, 250_000, 300_000][hash(`shots|${id}`) % 3];
  const pcsCap = shotsCap * cav;
  const annual = k % 3 === 0; // vài khuôn cũ có cột FY2016
  const months = 10 + (hash(`m|${id}`) % 18);
  // Kết thúc trước tháng hiện tại 1…12 tháng
  const end = today().startOf('month').subtract(1 + (hash(`end|${id}`) % 12), 'month');
  const start = annual ? dayjs('2017-01-01') : end.subtract(months - 1, 'month');
  const span = annual ? end.diff(start, 'month') + 1 : months;
  const points = usagePoints(id, pcsCap, final, start, span, annual);
  const received = points.reduce((s, p) => s + (p.deliveredPcs ?? 0), 0);
  const drawingCode = `MD-${comp.code.split('-')[1]}-R${k + 1}`;
  return {
    id,
    stt: k + 1,
    drawingCode,
    partName: comp.name,
    supplierName: sup.name,
    supplierCode: sup.code,
    model: MODELS[hash(`model|${drawingCode}`) % MODELS.length],
    assetNo: assetNo(drawingCode),
    cavCount: cav,
    receivedPcs: received,
    pcsCap,
    shotsCap,
    usageRatio: round(received / pcsCap, 4),
    status: statusOf(received / pcsCap),
    statusText: REASONS[k],
    points,
    randCavText: null,
    partType: PART_TYPES[hash(`type|${drawingCode}`) % PART_TYPES.length],
  };
});

const retiredRow = (r: Retired): MoldRow => ({
  id: r.id,
  stt: r.stt,
  drawingCode: r.drawingCode,
  partName: r.partName,
  supplierName: r.supplierName,
  supplierCode: r.supplierCode,
  model: r.model,
  cavCount: r.cavCount,
  randCavText: r.randCavText,
  currentShots: r.receivedPcs,
  targetShots: r.pcsCap,
  percent: r.usageRatio,
  status: r.status,
  statusText: r.statusText,
  assetNo: r.assetNo,
  partType: r.partType,
});

route('GET', '/molds/retired', ({ query }) => paged(RETIRED.map(retiredRow), query, 20));

route('GET', '/molds/retired/:id/usage-history', ({ params }) => {
  const r = RETIRED.find((x) => x.id === Number(params.id));
  if (!r) return fail(404, 'RESOURCE_NOT_FOUND', `Không tìm thấy khuôn đã huỷ #${params.id}`);
  // Chỉ các trường của MoldUsageHistoryDto (bỏ stt / randCavText / partType của bảng danh sách)
  const out: MoldUsageHistory = {
    id: r.id,
    drawingCode: r.drawingCode,
    partName: r.partName,
    supplierName: r.supplierName,
    supplierCode: r.supplierCode,
    model: r.model,
    assetNo: r.assetNo,
    cavCount: r.cavCount,
    receivedPcs: r.receivedPcs,
    pcsCap: r.pcsCap,
    shotsCap: r.shotsCap,
    usageRatio: r.usageRatio,
    status: r.status,
    statusText: r.statusText,
    points: r.points,
  };
  return ok(out);
});
