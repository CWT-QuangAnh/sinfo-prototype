package com.smtv.dashboard.dkmt.api;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.dkmt.api.dto.DkmtSummaryDto;
import com.smtv.dashboard.dkmt.query.DkmtSummaryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** ĐKMT wall-tile summary ({@code /api/dashboard/dkmt/summary}) — Block 08 environmental conditions. */
@RestController
@RequestMapping("/api/dashboard/dkmt")
public class DkmtDashboardController {

    private final DkmtSummaryService service;

    public DkmtDashboardController(DkmtSummaryService service) {
        this.service = service;
    }

    @GetMapping("/summary")
    public ApiEnvelope<DkmtSummaryDto> summary() {
        return ApiEnvelope.ok(service.summary());
    }
}
