package com.smtv.dashboard.master.customer.controller;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import com.smtv.dashboard.master.customer.dto.CreateCustomerRequest;
import com.smtv.dashboard.master.customer.dto.CustomerDto;
import com.smtv.dashboard.master.customer.dto.UpdateCustomerRequest;
import com.smtv.dashboard.master.customer.service.CustomerService;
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

/**
 * Customer master CRUD — the reference controller for {@code /master/*} (mounted under the
 * {@code /api} server base, exposed at {@code /master/customers}).
 *
 * <p>Reads (list/get) are open to any authenticated user; mutations require {@code ROLE_ADMIN}
 * via method security. The actor id for audit stamping comes from the JWT principal.
 */
@RestController
@RequestMapping("/api/master/customers")
public class CustomerController {

    private final CustomerService svc;

    public CustomerController(CustomerService svc) {
        this.svc = svc;
    }

    @GetMapping
    public ApiEnvelope<List<CustomerDto>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            Pageable pageable) {
        Page<CustomerDto> page = svc.list(status, q, pageable);
        return ApiEnvelope.ok(page.getContent(), PageMeta.of(page));
    }

    @GetMapping("/{id}")
    public ApiEnvelope<CustomerDto> getById(@PathVariable Long id) {
        return ApiEnvelope.ok(svc.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ResponseEntity<ApiEnvelope<CustomerDto>> create(
            @Valid @RequestBody CreateCustomerRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        CustomerDto created = svc.create(req, claims.userId());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiEnvelope.ok(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_settings.master.edit')")
    public ApiEnvelope<CustomerDto> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateCustomerRequest req,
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
