package com.smtv.dashboard.master.component.controller;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import com.smtv.dashboard.master.component.dto.ComponentDto;
import com.smtv.dashboard.master.component.dto.CreateComponentRequest;
import com.smtv.dashboard.master.component.dto.UpdateComponentRequest;
import com.smtv.dashboard.master.component.service.ComponentService;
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

/** Component master CRUD ({@code /master/components}). Reads authenticated; mutations ADMIN-only.
 * List supports {@code supplierId}/{@code categoryId}/{@code customerId} FK filters. */
@RestController
@RequestMapping("/api/master/components")
public class ComponentController {

    private final ComponentService svc;

    public ComponentController(ComponentService svc) {
        this.svc = svc;
    }

    @GetMapping
    public ApiEnvelope<List<ComponentDto>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long supplierId,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) String q,
            Pageable pageable) {
        Page<ComponentDto> page = svc.list(status, supplierId, categoryId, customerId, q, pageable);
        return ApiEnvelope.ok(page.getContent(), PageMeta.of(page));
    }

    @GetMapping("/{id}")
    public ApiEnvelope<ComponentDto> getById(@PathVariable Long id) {
        return ApiEnvelope.ok(svc.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ResponseEntity<ApiEnvelope<ComponentDto>> create(
            @Valid @RequestBody CreateComponentRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        ComponentDto created = svc.create(req, claims.userId());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiEnvelope.ok(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ApiEnvelope<ComponentDto> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateComponentRequest req,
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
