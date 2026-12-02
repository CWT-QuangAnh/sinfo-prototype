// ─── Dữ liệu mẫu — tiện ích sinh số tiền định + lịch ─────────────────────────
//
// Không dùng Math.random: cùng 1 ngày, mọi lần mở đều ra cùng số liệu (demo ổn định).
// Mốc thời gian = NGÀY THẬT của máy (UI Phase 1 lấy tháng hiện tại theo đồng hồ).

import dayjs, { type Dayjs } from 'dayjs';

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Số giả ngẫu nhiên 0…1 từ chuỗi seed. Đặt phần thay đổi (chỉ số) ở ĐẦU seed để phân bố đều. */
export const r01 = (seed: string) => (hash(seed) % 10_000) / 10_000;
export const pick = <T>(list: readonly T[], seed: string): T => list[hash(seed) % list.length];
export const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;
/** Gần phân phối chuẩn (−0.5 … 0.5, tập trung giữa). */
export const noise = (seed: string) => (r01(`a|${seed}`) + r01(`b|${seed}`) + r01(`c|${seed}`)) / 3 - 0.5;

export const today = (): Dayjs => dayjs().startOf('day');
export const iso = (d: Dayjs) => d.format('YYYY-MM-DD');
export const monthOf = (d: Dayjs) => d.format('YYYY-MM');
export const currentMonth = () => monthOf(today());

/** Mọi ngày làm việc của tháng (bỏ Chủ nhật). */
export function workDaysOfMonth(month: string): string[] {
  const start = dayjs(`${month}-01`);
  const out: string[] = [];
  for (let d = start; d.isSame(start, 'month'); d = d.add(1, 'day')) if (d.day() !== 0) out.push(iso(d));
  return out;
}

/** Ngày làm việc đã qua (tính cả hôm nay) của tháng. */
export const pastWorkDays = (month: string) => workDaysOfMonth(month).filter((d) => d <= iso(today()));

/** Tháng không nằm trong tương lai. */
export const isKnownMonth = (month: string) => /^\d{4}-\d{2}$/.test(month) && month <= currentMonth();

/** Mã số dùng làm id: (năm·12 + tháng)·100000 + thứ tự. */
export const monthBase = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return (y * 12 + m) * 100_000;
};

/** Ngày đang làm dở: hôm nay chỉ tính phần đã trôi qua của ca (≈ 40%). */
export const dayFraction = (date: string) => (date === iso(today()) ? 0.4 : 1);

/** OK / △ (ngoài 80% dung sai) / NG cho 1 giá trị với giới hạn tuyệt đối. */
export function judge(v: number, lsl: number, usl: number): 'ok' | 'warn' | 'ng' {
  if (v < lsl || v > usl) return 'ng';
  const mid = (usl + lsl) / 2;
  return Math.abs(v - mid) > 0.8 * ((usl - lsl) / 2) ? 'warn' : 'ok';
}

export const worst = (vs: ('ok' | 'warn' | 'ng')[]) => (vs.includes('ng') ? 'ng' : vs.includes('warn') ? 'warn' : 'ok');
