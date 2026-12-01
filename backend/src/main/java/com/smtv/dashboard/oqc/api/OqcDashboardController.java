package com.smtv.dashboard.oqc.api;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.oqc.api.dto.OqcLotCardDto;
import com.smtv.dashboard.oqc.api.dto.OqcSummaryDto;
import com.smtv.dashboard.oqc.query.OqcLotCardService;
import com.smtv.dashboard.oqc.query.OqcSummaryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** OQC dashboard aggregates ({@code /api/dashboard/oqc}). Reads authenticated (any role). */
@RestController
@RequestMapping("/api/dashboard/oqc")
public class OqcDashboardController {

    private final OqcSummaryService summaryService;
    private final OqcLotCardService lotCardService;

    public OqcDashboardController(OqcSummaryService summaryService, OqcLotCardService lotCardService) {
        this.summaryService = summaryService;
        this.lotCardService = lotCardService;
    }

    @GetMapping("/summary")
    public ApiEnvelope<OqcSummaryDto> summary(@RequestParam(required = false) String month) {
        // null/blank month → latest month with data (the wall queries with no month).
        return ApiEnvelope.ok(summaryService.forMonth(month));
    }

    @GetMapping("/lot-cards")
    public ApiEnvelope<List<OqcLotCardDto>> lotCards(@RequestParam(defaultValue = "5") int limit,
                                                     @RequestParam(required = false) String month) {
        // null/blank month → latest month with measured data (the wall passes none / the current month).
        return ApiEnvelope.ok(lotCardService.recent(limit, month));
    }
}
