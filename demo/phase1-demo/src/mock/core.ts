// ─── Mock API — lõi định tuyến ───────────────────────────────────────────────
//
// Bản demo Phase 1 chạy KHÔNG backend: mọi request của `apiClient` (axios) được trả lời bởi bảng
// route trong `src/mock/handlers/*`. Giao diện giữ nguyên 100% — chỉ thay nguồn dữ liệu.
// Bật bằng VITE_MOCK=1 (xem .env). Route chưa có → trả lỗi 404 rõ ràng + cảnh báo console,
// để biết màn nào còn thiếu dữ liệu.

import type { Envelope, PageMeta } from '@/types/api';

export type MockRequest = {
  method: string;
  /** Đường dẫn sau base URL, không query (vd "/iqc/lots/12"). */
  path: string;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
};

/** Handler trả về: dữ liệu thường, trang dữ liệu, file, hoặc lỗi. */
export type MockResult =
  | { kind: 'data'; data: unknown; meta?: PageMeta | null }
  | { kind: 'blob'; blob: Blob; filename: string }
  | { kind: 'error'; status: number; code: string; message: string };

export type MockHandler = (req: MockRequest) => MockResult | unknown;

type Route = { method: string; pattern: RegExp; keys: string[]; handler: MockHandler };

const routes: Route[] = [];

/** Đăng ký route; `path` dùng `:param` (vd "/iqc/lots/:id"). */
export function route(method: string, path: string, handler: MockHandler) {
  const keys: string[] = [];
  const pattern = new RegExp(
    '^' +
      path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\?:([a-zA-Z]+)/g, (_, k: string) => {
        keys.push(k);
        return '([^/]+)';
      }) +
      '$',
  );
  routes.push({ method: method.toUpperCase(), pattern, keys, handler });
}

export const ok = (data: unknown): MockResult => ({ kind: 'data', data });
export const fail = (status: number, code: string, message: string): MockResult => ({ kind: 'error', status, code, message });

/** Cắt trang theo `page` / `size` của query (mặc định 0 / 20), trả meta giống Spring Page. */
export function paged<T>(items: T[], query: URLSearchParams, defaultSize = 20): MockResult {
  const size = Math.max(1, Number(query.get('size') ?? defaultSize));
  const page = Math.max(0, Number(query.get('page') ?? 0));
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const slice = items.slice(page * size, (page + 1) * size);
  return {
    kind: 'data',
    data: slice,
    meta: {
      page,
      size,
      totalElements: items.length,
      totalPages,
      first: page === 0,
      last: page >= totalPages - 1,
      numberOfElements: slice.length,
    },
  };
}

export function envelope<T>(data: T, meta: PageMeta | null = null): Envelope<T> {
  return { success: true, data, error: null, meta, timestamp: new Date().toISOString(), traceId: 'mock' };
}

export function errorEnvelope(code: string, message: string): Envelope<null> {
  return {
    success: false,
    data: null,
    error: { code, messageKey: code, message },
    meta: null,
    timestamp: new Date().toISOString(),
    traceId: 'mock',
  };
}

export function resolve(method: string, path: string): { route: Route; params: Record<string, string> } | null {
  for (const r of routes) {
    if (r.method !== method.toUpperCase()) continue;
    const m = r.pattern.exec(path);
    if (!m) continue;
    const params: Record<string, string> = {};
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    return { route: r, params };
  }
  return null;
}

const isResult = (v: unknown): v is MockResult =>
  !!v && typeof v === 'object' && 'kind' in v && ['data', 'blob', 'error'].includes((v as MockResult).kind);

export function run(handler: MockHandler, req: MockRequest): MockResult {
  const out = handler(req);
  return isResult(out) ? out : ok(out ?? null);
}
