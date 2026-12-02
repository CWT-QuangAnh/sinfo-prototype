// ─── Dữ liệu mẫu — tiện ích chung cho màn chi tiết OQC / IPQC ────────────────
//
// Tháng ↔ id phiếu, khoảng ngày → danh sách tháng, thống kê SPC (giống SpcStats của backend:
// σ tổng thể, histogram theo khoảng dữ liệu), xuất CSV, tên người kiểm.

import dayjs from 'dayjs';
import type { SpcResult } from '@/api/oqc/spc';
import { currentMonth, hash } from './seed';

/** id phiếu = monthBase(tháng) + thứ tự → tháng "YYYY-MM". */
export function monthOfId(id: number): string {
  const k = Math.floor(id / 100_000);
  const y = Math.floor((k - 1) / 12);
  const m = k - y * 12;
  return `${y}-${String(m).padStart(2, '0')}`;
}

/**
 * Các tháng (mới nhất trước) phủ khoảng [from, to]. Thiếu `from` → lùi `back` tháng; thiếu `to` → tháng
 * hiện tại. Không vượt quá tháng hiện tại, tối đa 24 tháng.
 */
export function monthsBetween(from?: string | null, to?: string | null, back = 12): string[] {
  const cur = currentMonth();
  let end = to ? to.slice(0, 7) : cur;
  if (end > cur) end = cur;
  const start = from ? from.slice(0, 7) : dayjs(`${end}-01`).subtract(back - 1, 'month').format('YYYY-MM');
  const out: string[] = [];
  for (let d = dayjs(`${end}-01`); d.format('YYYY-MM') >= start && out.length < 24; d = d.subtract(1, 'month')) {
    out.push(d.format('YYYY-MM'));
  }
  return out;
}

export const inRange = (date: string, from?: string | null, to?: string | null) =>
  (!from || date >= from) && (!to || date <= to);

/** Thống kê SPC 2 phía — công thức như SpcStats.compute (σ tổng thể, Cp/Cpk null khi không biến thiên). */
export function spcStats(values: number[], lsl: number, usl: number, bins = 9): SpcResult {
  const n = values.length;
  if (n === 0) return { n: 0, mean: 0, stdDev: 0, min: 0, max: 0, cp: null, cpk: null, histogram: [] };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / n);
  const degenerate = max === min;
  return {
    n,
    mean,
    stdDev: sd,
    min,
    max,
    cp: degenerate ? null : (usl - lsl) / (6 * sd),
    cpk: degenerate ? null : Math.min(usl - mean, mean - lsl) / (3 * sd),
    histogram: histogram(values, min, max, bins),
  };
}

function histogram(values: number[], min: number, max: number, bins: number): SpcResult['histogram'] {
  if (max <= min) {
    const eps = min === 0 ? 0.5 : Math.abs(min) * 0.001;
    return [{ lower: min - eps, upper: max + eps, count: values.length }];
  }
  const k = bins > 0 ? bins : Math.min(20, Math.max(5, Math.round(Math.sqrt(values.length))));
  const width = (max - min) / k;
  const counts = new Array<number>(k).fill(0);
  values.forEach((v) => counts[Math.min(k - 1, Math.max(0, Math.floor((v - min) / width)))]++);
  return counts.map((count, i) => ({ lower: min + i * width, upper: min + (i + 1) * width, count }));
}

/** File CSV (có BOM để Excel đọc đúng tiếng Việt). */
export function csvBlob(rows: (string | number | null | undefined)[][]): Blob {
  const cell = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return new Blob(['﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' });
}

export const INSPECTORS = ['Nguyễn Thị Hoa', 'Trần Văn Nam', 'Lê Thị Thu', 'Phạm Minh Tuấn', 'Vũ Thị Lan', 'Đỗ Văn Hùng'];
export const APPROVERS = ['Hoàng Văn Long', 'Ngô Thị Mai', 'Bùi Quang Huy'];
export const nameOf = (list: readonly string[], seed: string) => list[hash(seed) % list.length];
