package com.smtv.dashboard.attachment.service;

import com.smtv.dashboard.attachment.api.dto.AttachmentDto;
import com.smtv.dashboard.attachment.entity.OwnerType;
import com.smtv.dashboard.attachment.entity.RecordAttachment;
import com.smtv.dashboard.attachment.repository.RecordAttachmentRepository;
import com.smtv.dashboard.attachment.storage.AttachmentStorageService;
import com.smtv.dashboard.attachment.validate.AttachmentValidator;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/** Orchestrates attachment list/upload/delete/download. All reads/writes are fully materialized inside
 *  the transactional boundary (open-in-view is off). Uploads validate the owner exists + each file
 *  passes the allowlist before any bytes hit disk; a delete is scoped to its owner so one record's id
 *  cannot reach another's files. */
@Service
public class AttachmentService {

    private final RecordAttachmentRepository repo;
    private final AttachmentStorageService storage;
    private final AttachmentValidator validator;
    private final OwnerExistenceChecker ownerChecker;

    public AttachmentService(RecordAttachmentRepository repo, AttachmentStorageService storage,
                             AttachmentValidator validator, OwnerExistenceChecker ownerChecker) {
        this.repo = repo;
        this.storage = storage;
        this.validator = validator;
        this.ownerChecker = ownerChecker;
    }

    @Transactional(readOnly = true)
    public List<AttachmentDto> list(OwnerType ownerType, Long ownerId) {
        requireOwner(ownerType, ownerId);
        return repo.findByOwnerTypeAndOwnerIdOrderByUploadedAtAsc(ownerType, ownerId)
            .stream().map(AttachmentDto::from).toList();
    }

    @Transactional
    public List<AttachmentDto> upload(OwnerType ownerType, Long ownerId,
                                      List<MultipartFile> files, String username) {
        requireOwner(ownerType, ownerId);
        if (files == null || files.isEmpty()) {
            throw new com.smtv.dashboard.common.exception.BusinessException(
                "ATTACHMENT_EMPTY", "attachment.error.empty", "No files");
        }
        files.forEach(validator::validate);                       // validate ALL before storing ANY
        List<String> writtenKeys = new java.util.ArrayList<>();
        try {
            for (MultipartFile f : files) {
                String key = storage.store(ownerType, ownerId, f);
                writtenKeys.add(key);
                repo.save(new RecordAttachment(ownerType, ownerId, originalName(f),
                    f.getContentType(), f.getSize(), key, username));
            }
        } catch (RuntimeException e) {
            writtenKeys.forEach(storage::delete);                 // no partial files on failure
            throw e;
        }
        return list(ownerType, ownerId);
    }

    @Transactional
    public List<AttachmentDto> delete(OwnerType ownerType, Long ownerId, Long attachmentId) {
        RecordAttachment a = repo.findByIdAndOwnerTypeAndOwnerId(attachmentId, ownerType, ownerId)
            .orElseThrow(() -> new ResourceNotFoundException("Attachment", attachmentId));
        repo.delete(a);
        storage.delete(a.getStorageKey());                        // best-effort, after the row is gone
        return list(ownerType, ownerId);
    }

    @Transactional(readOnly = true)
    public Download download(OwnerType ownerType, Long ownerId, Long attachmentId) {
        RecordAttachment a = repo.findByIdAndOwnerTypeAndOwnerId(attachmentId, ownerType, ownerId)
            .orElseThrow(() -> new ResourceNotFoundException("Attachment", attachmentId));
        Resource res = storage.load(a.getStorageKey());
        if (!res.exists()) throw new ResourceNotFoundException("AttachmentFile", attachmentId);
        return new Download(res, a.getOriginalName(), a.getContentType());
    }

    private void requireOwner(OwnerType ownerType, Long ownerId) {
        if (!ownerChecker.exists(ownerType, ownerId)) {
            throw new ResourceNotFoundException(ownerType.name(), ownerId);
        }
    }

    private static String originalName(MultipartFile f) {
        String n = f.getOriginalFilename();
        return (n == null || n.isBlank()) ? "file" : n;
    }

    /** A loadable attachment for the controller to stream. */
    public record Download(Resource resource, String filename, String contentType) {}
}
