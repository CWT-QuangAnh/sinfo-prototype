package com.smtv.dashboard.claim.api;

import com.smtv.dashboard.claim.api.dto.ClaimSummaryDto;
import com.smtv.dashboard.claim.query.ClaimSummaryService;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.YearMonth;

/** Khối-1 dashboard aggregate ({@code /api/dashboard/complaints/summary}). Any role, view-only.
 *  Clock-injected "today" (OqcSummaryService precedent) so year/month defaults are testable. */
@RestController
@RequestMapping("/api/dashboard/complaints")
public class ClaimDashboardController {

    private final ClaimSummaryService service;
    private final Clock clock;

    public ClaimDashboardController(ClaimSummaryService service, Clock clock) {
        this.service = service;
        this.clock = clock;
    }

    @GetMapping("/summary")
    public ApiEnvelope<ClaimSummaryDto> summary(@RequestParam(required = false) Integer year) {
        YearMonth now = YearMonth.now(clock);
        int y = year != null ? year : now.getYear();
        return ApiEnvelope.ok(service.forYear(y, now));
    }
}
