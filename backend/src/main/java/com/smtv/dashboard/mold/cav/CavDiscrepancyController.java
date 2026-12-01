package com.smtv.dashboard.mold.cav;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.mold.cav.dto.CavDiscrepancyDto;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.YearMonth;

/** "Mã thiếu CAV" per inspection event for a month (default current). View-only (any authenticated
 *  role, no @PreAuthorize, matching the IQC/OQC/claim read convention). Surfaced on the IQC overview
 *  `cav` tab; lives under /api/iqc/ because that is where it is consumed, even though the defined set
 *  is mold data. Reads the materialized snapshot — no per-request set-diff. */
@RestController
@RequestMapping("/api/iqc/cav-discrepancy")
public class CavDiscrepancyController {

    private final CavDiscrepancyService service;

    public CavDiscrepancyController(CavDiscrepancyService service) { this.service = service; }

    @GetMapping
    public ApiEnvelope<CavDiscrepancyDto> discrepancy(@RequestParam(required = false) String month) {
        String ym = (month == null || month.isBlank()) ? YearMonth.now().toString() : month;
        return ApiEnvelope.ok(service.byMonth(ym));
    }
}
