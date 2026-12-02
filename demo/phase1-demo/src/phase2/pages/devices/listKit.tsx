// Bảng danh sách kiểu DataTable của c-QMS: tiêu đề bấm để sắp xếp, phân trang 20 dòng, nút thao tác dạng icon.

import { useMemo, useState, type ReactNode } from 'react';
import { DetailPager } from '@/components/common/DetailPager';

export const PAGE_SIZE = 20;

export type Sort<K extends string> = { key: K; dir: 1 | -1 } | null;

/** Sắp xếp + cắt trang. `value(row, key)` trả giá trị để so sánh. */
export function useSortedPage<T, K extends string>(rows: T[], value: (row: T, key: K) => string | number) {
  const [sort, setSort] = useState<Sort<K>>(null);
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    return [...rows].sort((a, b) => {
      const x = value(a, sort.key);
      const y = value(b, sort.key);
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const slice = sorted.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const toggle = (key: K) => setSort((s) => (s?.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));
  const pager = (
    <DetailPager
      meta={{ page: current, size: PAGE_SIZE, totalElements: sorted.length, totalPages: pages, first: current === 0, last: current >= pages - 1, numberOfElements: slice.length }}
      onPrev={() => setPage(Math.max(0, current - 1))}
      onNext={() => setPage(Math.min(pages - 1, current + 1))}
    />
  );
  return { slice, sort, toggle, pager, resetPage: () => setPage(0) };
}

export function SortTh<K extends string>({ k, sort, toggle, children, num }: { k: K; sort: Sort<K>; toggle: (k: K) => void; children: ReactNode; num?: boolean }) {
  const on = sort?.key === k;
  return (
    <th className={num ? 'num' : undefined} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => toggle(k)} aria-sort={on ? (sort!.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      {children}
      <span style={{ marginLeft: 4, opacity: on ? 1 : 0.25, fontSize: 10 }}>{on && sort!.dir === -1 ? '▼' : '▲'}</span>
    </th>
  );
}

const svg = (d: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
export const Icon = {
  plug: svg(<><path d="M9 2v6M15 2v6" /><path d="M6 8h12v3a6 6 0 0 1-12 0V8z" /><path d="M12 17v5" /></>),
  edit: svg(<><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>),
  trash: svg(<><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /></>),
  ruler: svg(<><path d="M3 17 17 3l4 4L7 21z" /><path d="M7 13l2 2M10 10l2 2M13 7l2 2" /></>),
  calendar: svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></>),
  calendarX: svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18M10 14l4 4M14 14l-4 4" /></>),
  hub: svg(<><circle cx="12" cy="12" r="3" /><circle cx="4" cy="5" r="2" /><circle cx="20" cy="5" r="2" /><circle cx="12" cy="21" r="2" /><path d="M6 6l4 4M18 6l-4 4M12 15v4" /></>),
};

/** Ô thống kê như KpiCard của c-QMS: icon màu + nhãn + số. */
export function Kpi({ icon, color, label, value, children }: { icon: ReactNode; color: string; label: string; value?: number; children?: ReactNode }) {
  return (
    <div className="panel p-4 flex gap-3 items-start" style={{ minWidth: 0 }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center', flexShrink: 0, color, background: `${color}1f` }}>{icon}</div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="hint">{label}</div>
        {value !== undefined && <div className="numeric" style={{ fontSize: 22, lineHeight: '28px', fontWeight: 700, color: 'var(--text)' }}>{value}</div>}
        {children}
      </div>
    </div>
  );
}
