// ─── Mock API — adapter axios ────────────────────────────────────────────────
//
// Thay adapter mạng của `apiClient` khi VITE_MOCK=1. Mọi lỗi trả về giữ đúng dạng envelope của
// backend, để interceptor trong client.ts xử lý y như bản thật (401 → refresh, lỗi → ApiErrorObject).

import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { AxiosError } from 'axios';
import { envelope, errorEnvelope, resolve, run, type MockRequest } from './core';
import './handlers';

/** Trễ giả lập mạng — đủ để thấy trạng thái "đang tải" như bản thật. */
const LATENCY_MS = 120;

function parseBody(data: unknown): unknown {
  if (typeof data !== 'string') return data ?? null;
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
}

function toRequest(config: InternalAxiosRequestConfig): MockRequest {
  const base = config.baseURL ?? '';
  let url = config.url ?? '';
  if (base && url.startsWith(base)) url = url.slice(base.length);
  const [path, qs] = url.split('?');
  const query = new URLSearchParams(qs ?? '');
  Object.entries((config.params ?? {}) as Record<string, unknown>).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return;
    if (Array.isArray(v)) v.forEach((x) => query.append(k, String(x)));
    else query.set(k, String(v));
  });
  return { method: (config.method ?? 'get').toUpperCase(), path, params: {}, query, body: parseBody(config.data) };
}

export const mockAdapter: AxiosAdapter = async (config) => {
  await new Promise((r) => setTimeout(r, LATENCY_MS));
  const req = toRequest(config);
  const hit = resolve(req.method, req.path);

  const respond = (status: number, data: unknown, headers: Record<string, string> = {}): AxiosResponse => ({
    data,
    status,
    statusText: String(status),
    headers,
    config,
    request: {},
  });
  const reject = (status: number, code: string, message: string) => {
    const response = respond(status, errorEnvelope(code, message));
    throw new AxiosError(message, String(status), config, {}, response);
  };

  if (!hit) {
    console.warn(`[mock] Chưa có route: ${req.method} ${req.path}${req.query.toString() ? `?${req.query}` : ''}`);
    return reject(404, 'MOCK_NOT_FOUND', `Dữ liệu mẫu chưa có cho ${req.method} ${req.path}`);
  }

  const result = run(hit.route.handler, { ...req, params: hit.params });
  if (result.kind === 'error') return reject(result.status, result.code, result.message);
  if (result.kind === 'blob') {
    return respond(200, result.blob, { 'content-disposition': `attachment; filename="${encodeURIComponent(result.filename)}"` });
  }
  return respond(200, envelope(result.data, result.meta ?? null));
};
