package com.smtv.dashboard.master.supplier.controller;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import com.smtv.dashboard.master.supplier.dto.CreateSupplierRequest;
import com.smtv.dashboard.master.supplier.dto.SupplierDto;
import com.smtv.dashboard.master.supplier.dto.UpdateSupplierRequest;
import com.smtv.dashboard.master.supplier.service.SupplierService;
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

/** Supplier master CRUD ({@code /master/suppliers}). Reads authenticated; mutations ADMIN-only. */
@RestController
@RequestMapping("/api/master/suppliers")
public class SupplierController {

    private final SupplierService svc;

    public SupplierController(SupplierService svc) {
        this.svc = svc;
    }

    @GetMapping
    public ApiEnvelope<List<SupplierDto>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            Pageable pageable) {
        Page<SupplierDto> page = svc.list(status, q, pageable);
        return ApiEnvelope.ok(page.getContent(), PageMeta.of(page));
    }

    @GetMapping("/{id}")
    public ApiEnvelope<SupplierDto> getById(@PathVariable Long id) {
        return ApiEnvelope.ok(svc.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ResponseEntity<ApiEnvelope<SupplierDto>> create(
            @Valid @RequestBody CreateSupplierRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        SupplierDto created = svc.create(req, claims.userId());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiEnvelope.ok(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ApiEnvelope<SupplierDto> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateSupplierRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(svc.update(id, req, claims.userId()));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ApiEnvelope<Void> delete(@PathVariable Long id,
                                    @AuthenticationPrincipal JwtClaims claims) {
        svc.delete(id, claims.userId());
        return ApiEnvelope.ok(null);
    }
}
