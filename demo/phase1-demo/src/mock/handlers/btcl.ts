// ─── Mock API — BTCL / TTCL (danh sách sự cố) ────────────────────────────────
//
// Tháng hiện tại khớp tile Wall (/dashboard/btcl/summary): BTCL 1 (Linh kiện), TTCL 6
// (Linh kiện 3 · Thiết kế 1 · Sản xuất 2). Ba tháng trước mỗi tháng vài sự cố.
// Trả danh sách thường (unwrap), màn /btcl tự lọc theo tháng / NCC / phân loại.

import dayjs from 'dayjs';
import type { BtclCategory, BtclIncidentRow, BtclType } from '@/api/btcl/types';
import { ok, route } from '../core';
import { IQC_COMPONENTS, supplierById } from '../data/master';
import { currentMonth, hash, pastWorkDays, workDaysOfMonth } from '../data/seed';

type Seed = { type: BtclType; category: BtclCategory; defect: string; origin: string; evaluation: string };

const ORIGIN: Record<BtclCategory, string[]> = {
  LINH_KIEN: ['IQC', 'Công đoạn JAM', 'Lắp ráp'],
  THIET_KE: ['Lắp ráp', 'Kiểm tra cuối'],
  SAN_XUAT: ['Quấn dây', 'Hàn', 'Lắp ráp'],
};

/** Tháng hiện tại — đúng cơ cấu của tile Wall. */
const CURRENT: Seed[] = [
  { type: 'BTCL', category: 'LINH_KIEN', defect: 'Kích thước đường kính trong vượt USL', origin: 'IQC', evaluation: 'NCC lỗi — yêu cầu đối sách 8D, tăng tần suất kiểm 3 lô kế tiếp' },
  { type: 'TTCL', category: 'LINH_KIEN', defect: 'Bavia tại mép linh kiện', origin: 'Công đoạn JAM', evaluation: 'Đã thông báo NCC, theo dõi lô tiếp theo' },
  { type: 'TTCL', category: 'LINH_KIEN', defect: 'Biến dạng nhẹ sau vận chuyển', origin: 'IQC', evaluation: 'Do đóng gói — NCC cải tiến khay chứa' },
  { type: 'TTCL', category: 'LINH_KIEN', defect: 'Lệch màu mạ', origin: 'Lắp ráp', evaluation: 'Không ảnh hưởng chức năng, chấp nhận đặc cách' },
  { type: 'TTCL', category: 'THIET_KE', defect: 'Khe hở lắp ghép nhỏ, khó lắp', origin: 'Lắp ráp', evaluation: 'Chuyển bộ phận thiết kế xem xét dung sai' },
  { type: 'TTCL', category: 'SAN_XUAT', defect: 'Mối hàn thiếu thiếc', origin: 'Hàn', evaluation: 'Hiệu chỉnh nhiệt độ mỏ hàn, đào tạo lại công nhân' },
  { type: 'TTCL', category: 'SAN_XUAT', defect: 'Quấn dây lệch số vòng', origin: 'Quấn dây', evaluation: 'Kiểm tra lại bộ đếm máy quấn, đã khắc phục' },
];

const DEFECTS: Record<BtclCategory, string[]> = {
  LINH_KIEN: ['Trầy xước bề mặt', 'Chiều cao ngoài dung sai', 'Rỉ sét nhẹ', 'Thiếu ren'],
  THIET_KE: ['Gân tăng cứng gây cấn khi lắp', 'Vị trí lỗ định vị không khớp'],
  SAN_XUAT: ['Dính dầu sau lắp ráp', 'Thiếu vòng đệm', 'Lực ép không đạt'],
};

function seedsOfMonth(month: string, back: number): Seed[] {
  if (back === 0) return CURRENT;
  const n = 3 + (hash(`n|btcl|${month}`) % 3);
  return Array.from({ length: n }, (_, k) => {
    const cats: BtclCategory[] = ['LINH_KIEN', 'LINH_KIEN', 'SAN_XUAT', 'THIET_KE'];
    const category = cats[hash(`${k}|cat|${month}`) % cats.length];
    const defects = DEFECTS[category];
    const origins = ORIGIN[category];
    return {
      type: k === 0 && back % 2 === 1 ? 'BTCL' : 'TTCL',
      category,
      defect: defects[hash(`${k}|d|${month}`) % defects.length],
      origin: origins[hash(`${k}|o|${month}`) % origins.length],
      evaluation: 'Đã có đối sách, theo dõi 3 lô tiếp theo — đóng',
    };
  });
}

function buildRows(): BtclIncidentRow[] {
  const out: BtclIncidentRow[] = [];
  for (let back = 0; back <= 3; back++) {
    const month = dayjs(`${currentMonth()}-01`).subtract(back, 'month').format('YYYY-MM');
    const worked = back === 0 ? pastWorkDays(month) : workDaysOfMonth(month);
    const days = worked.length ? worked : [`${month}-01`]; // ngày 1 rơi vào Chủ nhật
    seedsOfMonth(month, back).forEach((s, k, all) => {
      // Rải đều sự cố trên các ngày làm việc đã qua của tháng
      const date = days[Math.min(days.length - 1, Math.floor(((k + 0.5) * days.length) / all.length))];
      const comp = IQC_COMPONENTS[hash(`${k}|comp|btcl|${month}`) % IQC_COMPONENTS.length];
      const sup = supplierById(comp.supplierId);
      const den = [500, 1000, 2000, 3000, 5000][hash(`${k}|den|${month}`) % 5];
      const num = 1 + (hash(`${k}|num|${month}`) % (s.type === 'BTCL' ? 12 : 4));
      out.push({
        id: (Number(month.replace('-', '')) % 10_000) * 100 + k + 1,
        type: s.type,
        occurredOn: date,
        partCode: comp.code,
        partName: comp.name,
        defectName: s.defect,
        supplierName: sup.name,
        supplierCode: sup.code,
        category: s.category,
        rateText: `${num}/${den.toLocaleString('en-US')}`,
        evaluation: s.evaluation,
        origin: s.origin,
        lotNoRaw: `${comp.code}-${dayjs(date).format('YYMMDD')}`,
        occurrenceCount: 1 + (hash(`${k}|occ|${month}`) % 2),
      });
    });
  }
  // Mới nhất trước
  return out.sort((a, b) => (b.occurredOn ?? '').localeCompare(a.occurredOn ?? '') || b.id - a.id);
}

route('GET', '/btcl', () => ok(buildRows()));
