package com.smtv.dashboard.attachment.api.dto;

import com.smtv.dashboard.attachment.entity.OwnerType;
import com.smtv.dashboard.attachment.entity.RecordAttachment;

import java.time.Instant;

/** One attachment's metadata as returned to the client. The download URL is built client-side from id. */
public record AttachmentDto(
    Long id,
    OwnerType ownerType,
    Long ownerId,
    String originalName,
    String contentType,
    long sizeBytes,
    String uploadedBy,
    Instant uploadedAt
) {
    public static AttachmentDto from(RecordAttachment a) {
        return new AttachmentDto(a.getId(), a.getOwnerType(), a.getOwnerId(), a.getOriginalName(),
            a.getContentType(), a.getSizeBytes(), a.getUploadedBy(), a.getUploadedAt());
    }
}
