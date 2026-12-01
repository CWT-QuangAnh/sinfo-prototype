package com.smtv.dashboard.master.defecttype.controller;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import com.smtv.dashboard.master.defecttype.dto.CreateDefectTypeRequest;
import com.smtv.dashboard.master.defecttype.dto.DefectTypeDto;
import com.smtv.dashboard.master.defecttype.dto.UpdateDefectTypeRequest;
import com.smtv.dashboard.master.defecttype.service.DefectTypeService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** DefectType master CRUD ({@code /master/defect-types}). Reads authenticated; mutations
 * ADMIN-only. List supports an extra {@code causeGroup} filter. */
@RestController
@RequestMapping("/api/master/defect-types")
public class DefectTypeController {

    private final DefectTypeService svc;

    public DefectTypeController(DefectTypeService svc) {
        this.svc = svc;
    }

    @GetMapping
    public ApiEnvelope<List<DefectTypeDto>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String causeGroup,
            @RequestParam(required = false) String q,
            Pageable pageable) {
        Page<DefectTypeDto> page = svc.list(status, causeGroup, q, pageable);
        return ApiEnvelope.ok(page.getContent(), PageMeta.of(page));
    }

    @GetMapping("/{id}")
    public ApiEnvelope<DefectTypeDto> getById(@PathVariable Long id) {
        return ApiEnvelope.ok(svc.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ResponseEntity<ApiEnvelope<DefectTypeDto>> create(
            @Valid @RequestBody CreateDefectTypeRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        DefectTypeDto created = svc.create(req, claims.userId());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiEnvelope.ok(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ApiEnvelope<DefectTypeDto> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateDefectTypeRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(svc.update(id, req, claims.userId()));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ApiEnvelope<Void> delete(@PathVariable Long id,
                                    @AuthenticationPrincipal JwtClaims claims) {
        svc.softDelete(id, claims.userId());
        return ApiEnvelope.ok(null);
    }
}
