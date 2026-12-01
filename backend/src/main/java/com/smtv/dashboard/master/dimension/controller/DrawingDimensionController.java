package com.smtv.dashboard.master.dimension.controller;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.master.dimension.dto.CreateDimensionRequest;
import com.smtv.dashboard.master.dimension.dto.DimensionDto;
import com.smtv.dashboard.master.dimension.dto.UpdateDimensionRequest;
import com.smtv.dashboard.master.dimension.service.DrawingDimensionService;
import jakarta.validation.Valid;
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

/**
 * Drawing-dimension CRUD. List/create live under the parent component
 * ({@code /master/components/{componentId}/dimensions}); get/update/delete address a dimension
 * directly ({@code /master/dimensions/{id}}). Reads authenticated; mutations ADMIN-only.
 */
@RestController
@RequestMapping("/api/master")
public class DrawingDimensionController {

    private final DrawingDimensionService svc;

    public DrawingDimensionController(DrawingDimensionService svc) {
        this.svc = svc;
    }

    @GetMapping("/components/{componentId}/dimensions")
    public ApiEnvelope<List<DimensionDto>> listByComponent(
            @PathVariable Long componentId,
            @RequestParam(required = false) String version) {
        return ApiEnvelope.ok(svc.listByComponent(componentId, version));
    }

    @PostMapping("/components/{componentId}/dimensions")
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ResponseEntity<ApiEnvelope<DimensionDto>> create(
            @PathVariable Long componentId,
            @Valid @RequestBody CreateDimensionRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        DimensionDto created = svc.create(componentId, req, claims.userId());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiEnvelope.ok(created));
    }

    @GetMapping("/dimensions/{id}")
    public ApiEnvelope<DimensionDto> getById(@PathVariable Long id) {
        return ApiEnvelope.ok(svc.getById(id));
    }

    @PutMapping("/dimensions/{id}")
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ApiEnvelope<DimensionDto> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateDimensionRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(svc.update(id, req, claims.userId()));
    }

    @DeleteMapping("/dimensions/{id}")
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ApiEnvelope<Void> delete(@PathVariable Long id,
                                    @AuthenticationPrincipal JwtClaims claims) {
        svc.softDelete(id, claims.userId());
        return ApiEnvelope.ok(null);
    }
}
