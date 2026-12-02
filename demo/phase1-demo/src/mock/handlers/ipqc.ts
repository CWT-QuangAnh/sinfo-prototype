// ─── Mock API — IPQC: KPI theo máy, danh sách đo, phiếu, SPC, mã bản vẽ, xuất phiếu ──
//
// Phiếu của 1 máy = `ipqcLotsOf(tháng)` lọc theo máy → khớp cột tiến độ từng máy trên Wall.

import type { IpqcMachine, IpqcMachineSummary, IpqcSkuOption, IpqcSpcResponse } from '@/api/ipqc/types';
import { fail, paged, route } from '../core';
import { ipqcLotsOf, type IpqcLot } from '../data/lots';
import { currentMonth, hash } from '../data/seed';
import { csvBlob, spcStats } from '../data/detailShared';
import { ipqcItems, ipqcLotById, ipqcLotDetail, ipqcLotSummary, ipqcLotsBetween, skuOfLot, skusOf } from '../data/ipqcDetail';

const MACHINES: IpqcMachine[] = ['JAM', 'COIL', 'WELD', 'PIN', 'ASSY', 'TAPE'];
const machineParam = (q: URLSearchParams): IpqcMachine | null => {
  const m = q.get('machine') as IpqcMachine | null;
  return m && MACHINES.includes(m) ? m : null;
};

// ─── KPI theo máy (cùng công thức với Wall: kế hoạch = đã đo + phần còn lại) ──

route('GET', '/ipqc/summary', ({ query }): IpqcMachineSummary | ReturnType<typeof fail> => {
  const machine = machineParam(query);
  if (!machine) return fail(400, 'VALIDATION', 'Thiếu máy');
  const month = query.get('month') || currentMonth();
  const lots = ipqcLotsOf(month).filter((l) => l.machine === machine);
  const ng = lots.filter((l) => l.result === 'ng').length;
  return {
    machine,
    month,
    plannedCount: lots.length + (hash(`plan|${machine}|${month}`) % 6),
    okCount: lots.length - ng,
    warnCount: lots.filter((l) => l.result === 'warn').length,
    ngCount: ng,
  };
});

// ─── Danh sách đo ────────────────────────────────────────────────────────────

route('GET', '/ipqc/lots', ({ query }) => {
  const machine = machineParam(query);
  const sku = query.get('sku');
  const model = query.get('model');
  const result = query.get('result');
  const rows = ipqcLotsBetween(query.get('from'), query.get('to'))
    .filter((l) => {
      if (machine && l.machine !== machine) return false;
      const s = skuOfLot(l);
      if (sku && s.sku !== sku) return false;
      if (model && s.model !== model) return false;
      if (result === 'ok') return l.result !== 'ng';
      if (result === 'ng') return l.result === 'ng';
      if (result === 'warn') return l.result === 'warn';
      return true;
    });
  // Cắt trang trước rồi mới dựng dòng.
  const page = paged(rows, query);
  return page.kind === 'data' ? { ...page, data: (page.data as IpqcLot[]).map(ipqcLotSummary) } : page;
});

route('GET', '/ipqc/lots/:id', ({ params }) => {
  const lot = ipqcLotById(Number(params.id));
  return lot ? ipqcLotDetail(lot) : fail(404, 'NOT_FOUND', 'Không tìm thấy phiếu IPQC');
});

// ─── SPC 1 hạng mục: chỉ lô này, hoặc gộp cùng máy + mã + model trong khoảng ngày ──

route('GET', '/ipqc/lots/:lot/items/:item/spc', ({ params, query }): IpqcSpcResponse | ReturnType<typeof fail> => {
  const lot = ipqcLotById(Number(params.lot));
  if (!lot) return fail(404, 'NOT_FOUND', 'Không tìm thấy phiếu IPQC');
  const ordinal = Number(params.item) % 100;
  const item = ipqcItems(lot).find((it) => it.ordinal === ordinal);
  if (!item || item.type !== 'dim' || item.lsl == null || item.usl == null) {
    return fail(400, 'VALIDATION', 'Hạng mục không phải kích thước');
  }
  const { lsl, usl } = item;
  const bins = Number(query.get('bins') ?? 9);
  const from = query.get('from');
  const to = query.get('to');
  const point = (l: IpqcLot, vals: number[]) => {
    const s = spcStats(vals, lsl, usl, 1);
    return { lotId: l.id, date: l.date, shift: ipqcLotSummary(l).shift, cpk: s.cpk, mean: s.mean, n: s.n };
  };

  if (!from || !to) {
    return { spc: spcStats(item.readings, lsl, usl, bins), trend: [point(lot, item.readings)] };
  }
  if (from > to) return fail(400, 'VALIDATION', 'from phải trước to');

  const key = skuOfLot(lot);
  const peers = ipqcLotsBetween(from, to)
    .filter((l) => l.machine === lot.machine && skuOfLot(l).sku === key.sku && skuOfLot(l).model === key.model)
    .reverse(); // cũ nhất trước
  const all: number[] = [];
  const trend = peers.map((l) => {
    const vals = ipqcItems(l).find((it) => it.ordinal === ordinal)?.readings ?? [];
    all.push(...vals);
    return point(l, vals);
  });
  return { spc: spcStats(all, lsl, usl, bins), trend };
});

// ─── Mã bản vẽ của máy ───────────────────────────────────────────────────────

route('GET', '/ipqc/skus', ({ query }): IpqcSkuOption[] => {
  const machine = machineParam(query);
  return machine ? skusOf(machine).map((s) => ({ ...s })) : [];
});

// ─── Xuất phiếu (CSV thay cho Excel ở bản demo) ──────────────────────────────

route('GET', '/ipqc/lots/:id/export', ({ params }) => {
  const lot = ipqcLotById(Number(params.id));
  if (!lot) return fail(404, 'NOT_FOUND', 'Không tìm thấy phiếu IPQC');
  const d = ipqcLotDetail(lot);
  const reads = Math.max(...d.items.map((it) => it.readings.length), 1);
  const lotNo = `${d.machine}-${d.sku}-${d.inspectionDate.replace(/-/g, '')}-${lot.seq}`;
  const rows: (string | number | null)[][] = [
    [`PHIẾU KIỂM TRA IPQC — ${d.machine}`],
    ['Mã quản lý', d.formCode, 'Máy số', d.machineNo, 'Mã bản vẽ', d.sku],
    ['Model', d.model, 'Ngày kiểm tra', d.inspectionDate, 'Ca/giờ SX', d.shift],
    ['Người kiểm tra', d.operator, 'Người xác nhận', d.confirmedBy, 'Kết quả', d.verdict],
    ...(d.machine === 'PIN' ? [['Bản vẽ bobin', d.bobinDrawingNo, 'Bản vẽ pin', d.pinDrawingNo]] : []),
    [],
    ['STT', 'Hạng mục', 'Tiêu chuẩn', 'Dụng cụ', 'Đánh giá', ...Array.from({ length: reads }, (_, i) => String(i + 1))],
    ...d.items.map((it) => [
      it.stt,
      it.name,
      it.stdText,
      it.tool,
      it.verdict === 'NG' ? '✕' : it.verdict === 'WARN' ? '△' : '○',
      ...(it.type === 'check' ? Array.from({ length: reads }, () => '○') : it.readings),
    ]),
  ];
  return { kind: 'blob', blob: csvBlob(rows), filename: `IPQC_${lotNo}.csv` };
});
