import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/auth';
import {
  useAttachments,
  useUploadAttachments,
  useDeleteAttachment,
  downloadAttachment,
} from '@/api/attachments/attachments';
import type { Attachment, AttachmentOwnerType } from '@/api/attachments/types';
import ConfirmDialog from '@/components/common/ConfirmDialog';

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AttachmentSection({
  ownerType,
  recordId,
  title,
}: {
  ownerType: AttachmentOwnerType;
  recordId: number;
  title?: string;
}) {
  const { t } = useTranslation();
  const a = (k: string) => t(`common.attachments.${k}`);
  const can = useAuthStore((s) => s.can);
  const canUpload = can('doisach.upload');
  const canDownload = can('doisach.download');
  const canDelete = can('doisach.delete');
  const fileInput = useRef<HTMLInputElement>(null);

  const { data, isLoading, isError } = useAttachments(ownerType, recordId);
  const upload = useUploadAttachments(ownerType, recordId);
  const remove = useDeleteAttachment(ownerType, recordId);
  const [pendingDelete, setPendingDelete] = useState<Attachment | null>(null);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length) upload.mutate(files);
    e.target.value = ''; // allow re-selecting the same file
  };

  return (
    <div className="stat-card p-4 mt-3" data-testid="attachment-section">
      <div className="flex items-center justify-between mb-2">
        <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
          {title ?? a('title')}
        </div>
        {canUpload && (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              data-testid="attachment-upload"
              disabled={upload.isPending}
              onClick={() => fileInput.current?.click()}
            >
              {upload.isPending ? a('uploading') : a('upload')}
            </button>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              data-testid="attachment-file-input"
              onChange={onPick}
            />
          </>
        )}
      </div>

      {isLoading && <div style={{ color: 'var(--muted)' }}>{a('loading')}</div>}
      {isError && <div style={{ color: 'var(--danger, #f87171)' }}>{a('error')}</div>}
      {upload.isError && (
        <div style={{ color: 'var(--danger, #f87171)' }} data-testid="upload-error">
          {t(
            `error.${(upload.error as { messageKey?: string })?.messageKey ?? ''}`,
            a('uploadFailed'),
          )}
        </div>
      )}

      {data && data.length === 0 && !isLoading && (
        <div style={{ color: 'var(--muted)' }}>{a('empty')}</div>
      )}

      <ul className="mt-1">
        {data?.map((att: Attachment) => (
          <li key={att.id} className="flex items-center justify-between py-1">
            <span className="truncate text-sm">
              {att.originalName}{' '}
              <span className="numeric" style={{ color: 'var(--muted)' }}>
                ({formatSize(att.sizeBytes)})
              </span>
            </span>
            <span className="flex gap-2">
              {canDownload && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  data-testid={`download-${att.id}`}
                  onClick={() => downloadAttachment(ownerType, recordId, att)}
                >
                  {a('download')}
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  data-testid={`delete-${att.id}`}
                  disabled={remove.isPending}
                  onClick={() => setPendingDelete(att)}
                >
                  {a('delete')}
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {pendingDelete && (
        <ConfirmDialog
          idPrefix="del-attachment"
          title={t('common.confirm.deleteTitle')}
          body={a('confirmDelete')}
          cancelLabel={t('common.button.cancel')}
          confirmLabel={a('delete')}
          loading={remove.isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            remove.mutate(pendingDelete.id);
            setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
}
