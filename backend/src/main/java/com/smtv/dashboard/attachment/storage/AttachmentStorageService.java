package com.smtv.dashboard.attachment.storage;

import com.smtv.dashboard.attachment.entity.OwnerType;
import com.smtv.dashboard.common.exception.BusinessException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.PathResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.UUID;

/** Reads/writes attachment bytes on local disk under a configured root. The on-disk name is a
 *  server-generated UUID (+ sanitized extension) so a hostile original filename can neither collide
 *  nor traverse out of the root. The DB stores only the returned relative {@code storageKey}. */
@Service
public class AttachmentStorageService {

    private final Path root;

    public AttachmentStorageService(@Value("${smtv.attachments.storage-dir}") String storageDir) {
        this.root = Paths.get(storageDir).toAbsolutePath().normalize();
    }

    /** Persist the file and return its relative storage key ({@code <OWNER_TYPE>/<ownerId>/<uuid><ext>}). */
    public String store(OwnerType ownerType, Long ownerId, MultipartFile file) {
        String ext = extensionOf(file.getOriginalFilename());
        String key = ownerType.name() + "/" + ownerId + "/" + UUID.randomUUID() + ext;
        Path target = root.resolve(key).normalize();
        if (!target.startsWith(root)) {
            throw new BusinessException("ATTACHMENT_INVALID", "attachment.error.type", "Invalid storage path");
        }
        try {
            Files.createDirectories(target.getParent());
            file.transferTo(target);
        } catch (IOException e) {
            throw new UncheckedIOException("Failed to store attachment", e);
        }
        return key;
    }

    public Resource load(String storageKey) {
        return new PathResource(root.resolve(storageKey).normalize());
    }

    /** Best-effort delete; a missing file is not an error (the row is already gone or never landed). */
    public void delete(String storageKey) {
        try {
            Files.deleteIfExists(root.resolve(storageKey).normalize());
        } catch (IOException e) {
            // Orphan file is harmless (never served). Swallow + let caller log if desired.
        }
    }

    /** Lower-cased extension including the dot (e.g. ".pdf"), or "" when absent. Strips any path parts. */
    private static String extensionOf(String filename) {
        if (filename == null) return "";
        String name = Paths.get(filename).getFileName().toString();
        int dot = name.lastIndexOf('.');
        if (dot < 0 || dot == name.length() - 1) return "";
        String ext = name.substring(dot).toLowerCase();
        return ext.matches("\\.[a-z0-9]{1,10}") ? ext : "";
    }
}
