// ─── Bản vẽ + balloon + hướng dẫn đo của mã hàng ─────────────────────────────
//
// Như c-QMS: bản vẽ gắn với mã hàng, mỗi hạng mục có vị trí balloon trên bản vẽ; hướng dẫn đo gắn với hạng mục.
// Dữ liệu thật: bản vẽ D16A18097011 (MCA 15TL) + balloon đặt tay, hướng dẫn đo K17A13097020 (SP-Q23-QC-BM05).
// Phần tải lên / sửa trên màn Mã hàng giữ trong bộ nhớ trình duyệt (F5 là mất), ảnh lưu dạng data URL.

import { create } from 'zustand';
import { useAuthStore } from '@/store/auth';
import REAL from './data/real.json';
import type { P2Item, P2Product } from './types';

export interface Drawing {
  src: string;
  name: string;
  by?: string;
  at?: string;
}

export interface Guide {
  tool: string;
  size?: string;
  condition: string;
  formCode?: string;
  note: string;
  images: { src: string }[];
  source: 'file' | 'user';
  by?: string;
  at?: string;
}

type RealGuideItem = { pos: string; size: string; tool: string; note: string | null; images: { src: string }[] };

function realGuide(p: P2Product, it: P2Item): Guide | null {
  if (p.code !== REAL.guide.part) return null;
  const g = (REAL.guide.items as RealGuideItem[]).find((x) => x.pos === it.no);
  if (!g) return null;
  return {
    tool: g.tool,
    size: g.size,
    condition: REAL.guide.condition,
    formCode: `${REAL.guide.formCode} · ${REAL.guide.issued}`,
    note: g.note ?? '',
    images: g.images.map((i) => ({ src: `/${i.src}` })),
    source: 'file',
  };
}

interface MediaState {
  drawings: Record<string, Drawing>;
  markers: Record<string, Record<string, { x: number; y: number } | null>>;
  guides: Record<string, Record<string, Guide>>;
  setDrawing: (productId: string, d: Drawing) => void;
  setMarker: (productId: string, itemKey: string, m: { x: number; y: number } | null) => void;
  setGuide: (productId: string, itemKey: string, g: Omit<Guide, 'source' | 'by' | 'at'>) => void;
}

const me = () => useAuthStore.getState().user?.username;

export const useMedia = create<MediaState>((set) => ({
  drawings: {},
  markers: {},
  guides: {},
  setDrawing: (pid, d) => set((s) => ({ drawings: { ...s.drawings, [pid]: { ...d, by: me(), at: new Date().toISOString() } }, markers: { ...s.markers, [pid]: {} } })),
  setMarker: (pid, key, m) => set((s) => ({ markers: { ...s.markers, [pid]: { ...(s.markers[pid] ?? {}), [key]: m } } })),
  setGuide: (pid, key, g) => set((s) => ({ guides: { ...s.guides, [pid]: { ...(s.guides[pid] ?? {}), [key]: { ...g, source: 'user', by: me(), at: new Date().toISOString() } } } })),
}));

type Media = Pick<MediaState, 'drawings' | 'markers' | 'guides'>;

/** Bản vẽ đang dùng: bản tải lên trên màn Mã hàng, nếu không thì bản vẽ thật của khách. */
export function drawingOf(p: P2Product, m: Media): Drawing | null {
  if (m.drawings[p.id]) return m.drawings[p.id];
  return p.drawing ? { src: `/${p.drawing}`, name: `${p.code} (${p.partnerName})` } : null;
}

/** Vị trí balloon (% khung ảnh). Tải bản vẽ mới → balloon cũ bị xoá, đặt lại từ đầu. */
export function markerOf(p: P2Product, it: P2Item, m: Media): { x: number; y: number } | null {
  const over = m.markers[p.id];
  if (over && it.key in over) return over[it.key];
  if (m.drawings[p.id]) return null;
  return it.marker ?? null;
}

export function guideOf(p: P2Product, it: P2Item, m: Media): Guide | null {
  return m.guides[p.id]?.[it.key] ?? realGuide(p, it);
}

export const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
