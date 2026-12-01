package com.smtv.dashboard.master.ipqccode.controller;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import com.smtv.dashboard.master.ipqccode.dto.CreateIpqcCodeRequest;
import com.smtv.dashboard.master.ipqccode.dto.IpqcCodeDto;
import com.smtv.dashboard.master.ipqccode.dto.UpdateIpqcCodeRequest;
import com.smtv.dashboard.master.ipqccode.service.IpqcCodeRegistryService;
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

@RestController
@RequestMapping("/api/master/ipqc-codes")
public class IpqcCodeRegistryController {

    private final IpqcCodeRegistryService svc;

    public IpqcCodeRegistryController(IpqcCodeRegistryService svc) {
        this.svc = svc;
    }

    @GetMapping
    public ApiEnvelope<List<IpqcCodeDto>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String machine,
            Pageable pageable) {
        Page<IpqcCodeDto> page = svc.list(status, q, machine, pageable);
        return ApiEnvelope.ok(page.getContent(), PageMeta.of(page));
    }

    @GetMapping("/{id}")
    public ApiEnvelope<IpqcCodeDto> getById(@PathVariable Long id) {
        return ApiEnvelope.ok(svc.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ResponseEntity<ApiEnvelope<IpqcCodeDto>> create(
            @Valid @RequestBody CreateIpqcCodeRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        IpqcCodeDto created = svc.create(req, claims.userId());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiEnvelope.ok(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ApiEnvelope<IpqcCodeDto> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateIpqcCodeRequest req,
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
