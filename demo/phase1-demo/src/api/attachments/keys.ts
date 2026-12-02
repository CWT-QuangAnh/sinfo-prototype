import type { AttachmentOwnerType } from './types';

export const attachmentKeys = {
  list: (ownerType: AttachmentOwnerType, recordId: number) =>
    ['attachments', ownerType, recordId] as const,
};
