import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrap } from '@/api/envelope';
import type { Envelope } from '@/types/api';
import { attachmentKeys } from './keys';
import type { Attachment, AttachmentOwnerType } from './types';

const base = (ownerType: AttachmentOwnerType, recordId: number) =>
  `/${ownerType}/${recordId}/attachments`;

export const useAttachments = (
  ownerType: AttachmentOwnerType,
  recordId: number,
  enabled = true,
) =>
  useQuery({
    queryKey: attachmentKeys.list(ownerType, recordId),
    enabled,
    queryFn: () =>
      apiClient
        .get<Envelope<Attachment[]>>(base(ownerType, recordId))
        .then((r) => unwrap(r.data)),
  });

export const useUploadAttachments = (ownerType: AttachmentOwnerType, recordId: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (files: File[]) => {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f));
      return apiClient
        .post<Envelope<Attachment[]>>(base(ownerType, recordId), fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((r) => unwrap(r.data));
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: attachmentKeys.list(ownerType, recordId) }),
  });
};

export const useDeleteAttachment = (ownerType: AttachmentOwnerType, recordId: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (attachmentId: number) =>
      apiClient
        .delete<Envelope<Attachment[]>>(`${base(ownerType, recordId)}/${attachmentId}`)
        .then((r) => unwrap(r.data)),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: attachmentKeys.list(ownerType, recordId) }),
  });
};

/** Download via the axios client (so JWT + refresh-retry apply), then trigger a browser save using
 *  the server-provided original filename. */
export async function downloadAttachment(
  ownerType: AttachmentOwnerType,
  recordId: number,
  att: Attachment,
): Promise<void> {
  const resp = await apiClient.get(`${base(ownerType, recordId)}/${att.id}/download`, {
    responseType: 'blob',
  });
  const url = URL.createObjectURL(resp.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = att.originalName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
