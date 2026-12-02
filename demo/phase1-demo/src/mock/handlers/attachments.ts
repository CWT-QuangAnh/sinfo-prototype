// ─── Mock API — Đối sách đính kèm (khiếu nại / BTCL / IQC / OQC / IPQC) ──────
//
// Lưu trong bộ nhớ của phiên demo (tải lại trang = mất file đã tải lên). Một số bản ghi có sẵn 1 file
// đối sách mẫu (tiền định theo id). Tải lên: ghi lại tên / kích thước / File gốc để tải về được.
// Như backend: list theo uploadedAt tăng dần; upload / delete trả lại cả danh sách.

import dayjs from 'dayjs';
import type { Attachment, AttachmentOwnerType } from '@/api/attachments/types';
import { fail, ok, route } from '../core';
import { hash } from '../data/seed';
import { demoUsername } from '../data/session';

const OWNER: Record<AttachmentOwnerType, Attachment['ownerType']> = {
  complaints: 'CLAIM',
  btcl: 'BTCL',
  iqc: 'IQC',
  oqc: 'OQC',
  ipqc: 'IPQC',
};

/** Như AttachmentValidator của backend: tối đa 50MB / file, chỉ PDF, ảnh, Office, txt / csv. */
const MAX_BYTES = 50 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain', 'text/csv',
]);

type Stored = { meta: Attachment; blob: Blob };

const store = new Map<string, Stored[]>();
let nextId = 1;

/** PDF 1 trang hợp lệ (chữ ASCII) để file mẫu tải về mở được. */
function samplePdf(title: string): Blob {
  const text = `Doi sach (du lieu demo) - ${title}`.replace(/[()\\]/g, '');
  const stream = `BT /F1 16 Tf 60 760 Td (${text}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objs.map((o, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => (pdf += `${String(o).padStart(10, '0')} 00000 n \n`));
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([pdf], { type: 'application/pdf' });
}

/** Bản ghi chưa từng mở → tạo danh sách, có thể kèm 1 file mẫu. */
function listOf(owner: AttachmentOwnerType, recordId: number): Stored[] {
  const key = `${owner}|${recordId}`;
  let list = store.get(key);
  if (!list) {
    list = [];
    // Khiếu nại / BTCL: ~2/3 đã có đối sách; phiếu IQC / OQC / IPQC: ~1/4
    const h = hash(`att|${key}`);
    const seeded = owner === 'complaints' || owner === 'btcl' ? h % 3 !== 0 : h % 4 === 0;
    if (seeded) {
      const blob = samplePdf(`${OWNER[owner]} #${recordId}`);
      list.push({
        meta: {
          id: nextId++,
          ownerType: OWNER[owner],
          ownerId: recordId,
          originalName: `DoiSach_${OWNER[owner]}_${recordId}.pdf`,
          contentType: 'application/pdf',
          sizeBytes: blob.size,
          uploadedBy: 'qc',
          uploadedAt: dayjs().subtract(1 + (h % 20), 'day').hour(9).minute(30).second(0).toISOString(),
        },
        blob,
      });
    }
    store.set(key, list);
  }
  return list;
}

const notFound = () => fail(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy tệp đính kèm');
const metas = (list: Stored[]) => list.map((s) => s.meta);
const idOf = (s: string) => (/^\d+$/.test(s) ? Number(s) : null);

// Đăng ký riêng từng loại bản ghi — không dùng ":owner" để khỏi đè route của nhóm khác.
(Object.keys(OWNER) as AttachmentOwnerType[]).forEach((owner) => {
  const base = `/${owner}/:recordId/attachments`;

  route('GET', base, ({ params }) => {
    const recordId = idOf(params.recordId);
    return recordId == null ? notFound() : ok(metas(listOf(owner, recordId)));
  });

  route('POST', base, ({ params, body }) => {
    const recordId = idOf(params.recordId);
    if (recordId == null) return notFound();
    const files = body instanceof FormData ? body.getAll('files').filter((f): f is File => f instanceof File) : [];
    // Lỗi nghiệp vụ → 422 như BusinessException của backend
    if (files.length === 0 || files.some((f) => f.size === 0)) return fail(422, 'ATTACHMENT_EMPTY', 'Tệp rỗng');
    const tooBig = files.find((f) => f.size > MAX_BYTES);
    if (tooBig) return fail(422, 'ATTACHMENT_TOO_LARGE', `Tệp ${tooBig.name} vượt quá 50MB`);
    const badType = files.find((f) => !ALLOWED_TYPES.has(f.type.toLowerCase()));
    if (badType) return fail(422, 'ATTACHMENT_BAD_TYPE', `Định dạng tệp ${badType.name} không được phép`);
    const list = listOf(owner, recordId);
    const by = demoUsername();
    files.forEach((f) =>
      list.push({
        meta: {
          id: nextId++,
          ownerType: OWNER[owner],
          ownerId: recordId,
          originalName: f.name || 'file',
          contentType: f.type,
          sizeBytes: f.size,
          uploadedBy: by,
          uploadedAt: new Date().toISOString(),
        },
        blob: f,
      }),
    );
    return ok(metas(list));
  });

  route('DELETE', `${base}/:attachmentId`, ({ params }) => {
    const recordId = idOf(params.recordId);
    if (recordId == null) return notFound();
    const list = listOf(owner, recordId);
    const i = list.findIndex((s) => s.meta.id === idOf(params.attachmentId));
    if (i < 0) return notFound();
    list.splice(i, 1);
    return ok(metas(list));
  });

  route('GET', `${base}/:attachmentId/download`, ({ params }) => {
    const recordId = idOf(params.recordId);
    if (recordId == null) return notFound();
    const hit = listOf(owner, recordId).find((s) => s.meta.id === idOf(params.attachmentId));
    return hit ? { kind: 'blob', blob: hit.blob, filename: hit.meta.originalName } : notFound();
  });
});
