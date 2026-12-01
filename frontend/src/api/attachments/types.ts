// The REST path segment for each attachable vertical (matches backend OwnerType.segment()).
export type AttachmentOwnerType = 'complaints' | 'btcl' | 'iqc' | 'oqc' | 'ipqc';

export interface Attachment {
  id: number;
  ownerType: 'CLAIM' | 'BTCL' | 'IQC' | 'OQC' | 'IPQC';
  ownerId: number;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  uploadedBy: string | null;
  uploadedAt: string; // ISO instant
}
