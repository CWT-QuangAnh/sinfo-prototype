package com.smtv.dashboard.mold.api;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.mold.api.dto.MoldSummaryDto;
import com.smtv.dashboard.mold.query.MoldSummaryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Block-7 dashboard aggregate ({@code /api/dashboard/molds/lifecycle}). Any role, view-only.
 *  No params (the FE refetches every 10 min). Buckets exclude UNTRACKED; topExpiring date is null. */
@RestController
@RequestMapping("/api/dashboard/molds")
public class MoldDashboardController {

    private final MoldSummaryService service;

    public MoldDashboardController(MoldSummaryService service) { this.service = service; }

    @GetMapping("/lifecycle")
    public ApiEnvelope<MoldSummaryDto> lifecycle() {
        return ApiEnvelope.ok(service.lifecycle());
    }
}
