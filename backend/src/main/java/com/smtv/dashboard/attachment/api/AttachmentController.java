package com.smtv.dashboard.attachment.api;

import com.smtv.dashboard.attachment.api.dto.AttachmentDto;
import com.smtv.dashboard.attachment.entity.OwnerType;
import com.smtv.dashboard.attachment.service.AttachmentService;
import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Document attachments for Claim ({@code complaints}) and BTCL ({@code btcl}) records. One controller
 * serves both verticals: {@code ownerType} is constrained to those two REST segments and resolved to
 * the canonical {@link OwnerType}. Phân quyền
 * tách theo quyền: {@code doisach.upload} / {@code doisach.download} / {@code doisach.delete}.
 * Riêng {@code list} vẫn mở cho mọi user đã đăng nhập — biết CÓ bao nhiêu đối sách khác với
 * tải nội dung về. Download returns raw bytes
 * (not an ApiEnvelope) — the documented exception to the envelope rule.
 */
@RestController
@RequestMapping("/api/{ownerType:complaints|btcl|iqc|oqc|ipqc}/{ownerId}/attachments")
public class AttachmentController {

    private final AttachmentService service;

    public AttachmentController(AttachmentService service) { this.service = service; }

    @GetMapping
    public ApiEnvelope<List<AttachmentDto>> list(@PathVariable String ownerType,
                                                 @PathVariable Long ownerId) {
        return ApiEnvelope.ok(service.list(OwnerType.fromSegment(ownerType), ownerId));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('PERM_doisach.upload')")
    public ApiEnvelope<List<AttachmentDto>> upload(@PathVariable String ownerType,
                                                   @PathVariable Long ownerId,
                                                   @RequestParam("files") List<MultipartFile> files,
                                                   @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(
            service.upload(OwnerType.fromSegment(ownerType), ownerId, files, claims.username()));
    }

    @DeleteMapping("/{attachmentId}")
    @PreAuthorize("hasAuthority('PERM_doisach.delete')")
    public ApiEnvelope<List<AttachmentDto>> delete(@PathVariable String ownerType,
                                                   @PathVariable Long ownerId,
                                                   @PathVariable Long attachmentId) {
        return ApiEnvelope.ok(
            service.delete(OwnerType.fromSegment(ownerType), ownerId, attachmentId));
    }

    @GetMapping("/{attachmentId}/download")
    @PreAuthorize("hasAuthority('PERM_doisach.download')")
    public ResponseEntity<Resource> download(@PathVariable String ownerType,
                                             @PathVariable Long ownerId,
                                             @PathVariable Long attachmentId) {
        AttachmentService.Download d =
            service.download(OwnerType.fromSegment(ownerType), ownerId, attachmentId);
        String encoded = URLEncoder.encode(d.filename(), StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION,
                "attachment; filename=\"" + d.filename() + "\"; filename*=UTF-8''" + encoded)
            .contentType(MediaType.parseMediaType(
                d.contentType() == null ? MediaType.APPLICATION_OCTET_STREAM_VALUE : d.contentType()))
            .body(d.resource());
    }
}
