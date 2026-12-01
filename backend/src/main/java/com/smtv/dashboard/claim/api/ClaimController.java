package com.smtv.dashboard.claim.api;

import com.smtv.dashboard.claim.api.dto.ComplaintRowDto;
import com.smtv.dashboard.claim.query.ClaimQueryService;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Khiếu nại list ({@code /api/complaints}). Reads authenticated (any role), view-only.
 *  Client sort is stripped — the repo JPQL carries its own ORDER BY (occurred_date DESC NULLS LAST). */
@RestController
@RequestMapping("/api/complaints")
public class ClaimController {

    private final ClaimQueryService query;

    public ClaimController(ClaimQueryService query) { this.query = query; }

    @GetMapping
    public ApiEnvelope<List<ComplaintRowDto>> list(Pageable pageable) {
        // The repo JPQL carries its own ORDER BY (occurred_date DESC NULLS LAST). Rebuild a fresh
        // PageRequest to strip any client-supplied sort (avoids a second ORDER BY → 500) and hard-cap
        // size at 500. The Pageable resolver clamps page<0→0 and size<1→default, so no exception
        // reaches GlobalExceptionHandler (which would otherwise surface PageRequest.of's IAE as a 500).
        Pageable capped = PageRequest.of(pageable.getPageNumber(), Math.min(pageable.getPageSize(), 500));
        Page<ComplaintRowDto> p = query.list(capped);
        return ApiEnvelope.ok(p.getContent(), PageMeta.of(p));
    }
}
