package com.smtv.dashboard.attachment.validate;

import com.smtv.dashboard.common.exception.BusinessException;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.util.Set;

/** Enforces the upload contract: non-empty, ≤50MB, content-type in the QC-document allowlist.
 *  Throws a typed {@link BusinessException} (→ 422) with an i18n messageKey on any violation. */
@Component
public class AttachmentValidator {

    public static final long MAX_BYTES = 50L * 1024 * 1024; // 50 MB

    private static final Set<String> ALLOWED_TYPES = Set.of(
        "application/pdf",
        "image/jpeg", "image/png", "image/gif", "image/webp",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-powerpoint",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "text/plain", "text/csv"
    );

    public void validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException("ATTACHMENT_EMPTY", "attachment.error.empty", "Empty file");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new BusinessException("ATTACHMENT_TOO_LARGE", "attachment.error.tooLarge", "File too large");
        }
        String type = file.getContentType();
        if (type == null || !ALLOWED_TYPES.contains(type.toLowerCase())) {
            throw new BusinessException("ATTACHMENT_BAD_TYPE", "attachment.error.type", "Disallowed type");
        }
    }
}
