// ─── Mock API — Khiếu nại khách hàng (danh sách) ─────────────────────────────
//
// Năm nay đúng 3 vụ, khớp tile Wall (/dashboard/complaints/summary): 1 Thông tin chất lượng (KYOCERA,
// trong tháng hiện tại → monthCount 1) + 2 Hợp tác (CANON, BROTHER). Thêm vài vụ các năm trước —
// màn /claim tự lọc năm hiện tại nên chỉ backend-giống, không hiện ra.
// Thứ tự như backend: occurredDate giảm dần.

import type { Dayjs } from 'dayjs';
import type { ClaimCategory, ComplaintRow } from '@/api/claim/types';
import { paged, route } from '../core';
import { customerByCode } from '../data/master';
import { iso, today } from '../data/seed';

type Seed = {
  at: Dayjs;
  customer: string;
  productIdx: number; // chỉ số trong CLAIM_PARTS
  category: ClaimCategory;
  defect: string;
  num: number;
  den: number;
  count?: number;
};

/** Mã clutch của các vụ khiếu nại lịch sử (dữ liệu mẫu riêng của màn Khiếu nại; OQC giờ chỉ còn MCA 15TL thật). */
const CLAIM_PARTS = [
  { code: 'D02MKT-001', customerPartNo: 'CL-5503' },
  { code: 'D02MKT-002', customerPartNo: 'CL-3310' },
  { code: 'D16A18097011', customerPartNo: 'D00APE-001' },
  { code: 'D02MKT-004', customerPartNo: 'CL-2804' },
  { code: 'D02MKT-005', customerPartNo: 'CL-5512' },
  { code: 'D02MKT-006', customerPartNo: 'CL-3322' },
  { code: 'D16A18097011', customerPartNo: 'D00APE-001' },
  { code: 'D02MKT-008', customerPartNo: 'CL-2815' },
  { code: 'D02MKT-009', customerPartNo: 'CL-6001' },
];

function seeds(): Seed[] {
  const t = today();
  // Giữ trong năm hiện tại (đầu năm có thể rơi vào tháng hiện tại — chấp nhận cho demo)
  const inYear = (d: Dayjs) => (d.year() === t.year() ? d : t.startOf('year'));
  return [
    { at: t.date(Math.max(1, t.date() - 3)), customer: 'KYOCERA', productIdx: 1, category: 'QUALITY_INFO', defect: 'Mô-men ma sát thấp hơn tiêu chuẩn', num: 2, den: 1200 },
    { at: inYear(t.subtract(2, 'month').date(14)), customer: 'CANON', productIdx: 0, category: 'COOPERATION', defect: 'Bụi bẩn bám trên bề mặt clutch', num: 3, den: 4800 },
    { at: inYear(t.subtract(5, 'month').date(21)), customer: 'BROTHER', productIdx: 2, category: 'COOPERATION', defect: 'Khắc dấu mờ, khó đọc mã', num: 1, den: 2500 },
    // Các năm trước
    { at: t.subtract(1, 'year').month(9).date(8), customer: 'CANON', productIdx: 4, category: 'CLAIM', defect: 'Kẹt trục khi lắp ráp — đường kính lỗ nhỏ', num: 5, den: 6300, count: 2 },
    { at: t.subtract(1, 'year').month(6).date(17), customer: 'PFU', productIdx: 3, category: 'QUALITY_INFO', defect: 'Trầy xước ngoại quan', num: 4, den: 3000 },
    { at: t.subtract(1, 'year').month(2).date(5), customer: 'KYOCERA', productIdx: 5, category: 'COOPERATION', defect: 'Thiếu nhãn trên thùng đóng gói', num: 1, den: 1000 },
    { at: t.subtract(2, 'year').month(10).date(26), customer: 'BROTHER', productIdx: 6, category: 'CLAIM', defect: 'Điện trở cuộn dây vượt dung sai', num: 3, den: 2000 },
    { at: t.subtract(2, 'year').month(4).date(12), customer: 'CANON', productIdx: 8, category: 'QUALITY_INFO', defect: 'Chiều cao clutch lệch chuẩn', num: 2, den: 5400 },
  ];
}

function buildRows(): ComplaintRow[] {
  const list = seeds().sort((a, b) => b.at.valueOf() - a.at.valueOf());
  // Tổng tháng / tổng năm = số vụ của cùng khách hàng trong tháng / năm đó
  const sameCust = (s: Seed, fmt: string) => list.filter((x) => x.customer === s.customer && x.at.format(fmt) === s.at.format(fmt)).length;
  return list.map((s, i) => {
    const p = CLAIM_PARTS[s.productIdx];
    return {
      id: 9000 + list.length - i,
      stt: list.length - i,
      productCode: p.code,
      customerPartCode: p.customerPartNo,
      defectName: s.defect,
      customerName: customerByCode(s.customer).name,
      customerCode: s.customer,
      occurredDate: iso(s.at),
      lotNo: `L${(i % 3) + 1}-${s.at.subtract(9, 'day').format('YYMMDD')}`,
      rateText: `${s.num}/${s.den.toLocaleString('en-US')}`,
      rateNum: s.num,
      rateDen: s.den,
      category: s.category,
      occurrenceCount: s.count ?? 1,
      totalMonth: sameCust(s, 'YYYY-MM'),
      totalYear: sameCust(s, 'YYYY'),
    };
  });
}

route('GET', '/complaints', ({ query }) => paged(buildRows(), query, 20));
