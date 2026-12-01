package com.smtv.dashboard.iqc.api;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.iqc.api.dto.IqcLotDetailDto;
import com.smtv.dashboard.iqc.api.dto.IqcLotSummaryDto;
import com.smtv.dashboard.iqc.api.dto.MeasurementTrendDto;
import com.smtv.dashboard.iqc.api.dto.SpcTrendDto;
import com.smtv.dashboard.iqc.entity.IqcLotStatus;
import com.smtv.dashboard.iqc.entity.IqcResultFilter;
import com.smtv.dashboard.iqc.export.IqcLotExportService;
import com.smtv.dashboard.iqc.initialeval.api.dto.InitialEvalDetailDto;
import com.smtv.dashboard.iqc.initialeval.api.dto.InitialEvalSummaryDto;
import com.smtv.dashboard.iqc.initialeval.query.IqcInitialEvalQueryService;
import com.smtv.dashboard.iqc.maintenance.IqcLotMaintenanceService;
import com.smtv.dashboard.iqc.maintenance.dto.PruneResultDto;
import com.smtv.dashboard.iqc.maintenance.dto.ReingestResultDto;
import com.smtv.dashboard.iqc.maintenance.dto.SourceCheckDto;
import com.smtv.dashboard.iqc.maintenance.dto.SyncResultDto;
import com.smtv.dashboard.iqc.query.IqcArrivalQueryService;
import com.smtv.dashboard.iqc.query.IqcQueryService;
import com.smtv.dashboard.iqc.query.IqcRecentDimensionService;
import com.smtv.dashboard.iqc.query.IqcSpcService;
import com.smtv.dashboard.iqc.query.IqcSpcTrendService;
import com.smtv.dashboard.iqc.query.IqcTrendService;
import com.smtv.dashboard.iqc.stats.MeasureSide;
import com.smtv.dashboard.iqc.stats.SpcResult;
import com.smtv.dashboard.master.component.dto.ComponentDto;
import com.smtv.dashboard.master.component.service.ComponentService;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;

/**
 * IQC lots API ({@code /api/iqc/lots}). Reads are authenticated (any role); the three source-maintenance
 * writes (re-ingest, prune, sync-master) need ADMIN, QC_MANAGER or OPERATOR (not VIEWER).
 */
@RestController
@RequestMapping("/api/iqc")
public class IqcController {

    private final IqcQueryService query;
    private final IqcTrendService trendService;
    private final IqcSpcService spcService;
    private final IqcSpcTrendService spcTrendService;
    private final IqcRecentDimensionService recentService;
    private final IqcArrivalQueryService arrivalQueryService;
    private final IqcInitialEvalQueryService initialEvalService;
    private final ComponentService componentService;
    private final IqcLotExportService exportService;
    private final IqcLotMaintenanceService maintenance;

    public IqcController(IqcQueryService query, IqcTrendService trendService, IqcSpcService spcService,
                         IqcSpcTrendService spcTrendService,
                         IqcRecentDimensionService recentService, IqcArrivalQueryService arrivalQueryService,
                         IqcInitialEvalQueryService initialEvalService, ComponentService componentService,
                         IqcLotExportService exportService, IqcLotMaintenanceService maintenance) {
        this.query = query;
        this.trendService = trendService;
        this.spcService = spcService;
        this.spcTrendService = spcTrendService;
        this.recentService = recentService;
        this.arrivalQueryService = arrivalQueryService;
        this.initialEvalService = initialEvalService;
        this.componentService = componentService;
        this.exportService = exportService;
        this.maintenance = maintenance;
    }

    /**
     * Components on the IQC whitelist ({@code iqc_component_registry}), for the "Mã linh kiện" filter on
     * the IQC detail screens. Distinct from {@code GET /api/master/components} (every ACTIVE component,
     * incl. OQC-provisioned) — this returns only whitelisted codes. Option value stays {@code id} so the
     * existing {@code componentId} filter round-trip is unchanged.
     */
    @GetMapping("/component-options")
    public ApiEnvelope<List<ComponentDto>> componentOptions() {
        return ApiEnvelope.ok(componentService.listIqcWhitelisted());
    }

    @GetMapping("/lots")
    public ApiEnvelope<List<IqcLotSummaryDto>> list(
            @RequestParam(required = false) Long componentId,
            @RequestParam(required = false) Long supplierId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String result,
            @RequestParam(required = false) String type,
            Pageable pageable) {
        // Parse the status/result filters via Enums.parse so an invalid value yields a 400
        // (InvalidEnumValueException), not a 500 — matching the codebase's string-param convention
        // (see ComponentController). status and result are independent and AND together.
        // The user-facing "Kết quả" contract is lowercase (result=ok|ng|warn), so normalise to the
        // enum's upper-case constant names before parsing; an unknown value still yields a clean 400.
        IqcLotStatus statusFilter = Enums.parse(IqcLotStatus.class, status, "status");
        String resultNormalized = result == null ? null : result.toUpperCase(Locale.ROOT);
        IqcResultFilter resultFilter = Enums.parse(IqcResultFilter.class, resultNormalized, "result");
        // inspection_mode is a free-form String column ('CAV'/'LOTNO'), not an enum — normalise case and
        // treat blank as "no filter". An unknown value simply matches no rows (honest empty page), so it
        // needs no 400 the way the enum params do.
        String typeFilter = (type == null || type.isBlank()) ? null : type.trim().toUpperCase(Locale.ROOT);
        Page<IqcLotSummaryDto> page = query.listLots(componentId, supplierId, from, to, statusFilter, resultFilter, typeFilter, pageable);
        return ApiEnvelope.ok(page.getContent(), PageMeta.of(page));
    }

    @GetMapping("/arrivals")
    public ApiEnvelope<List<com.smtv.dashboard.iqc.api.dto.IqcArrivalDto>> arrivals(
            @RequestParam(required = false) String month,
            @RequestParam(required = false) Long supplierId,
            @RequestParam(required = false) Long componentId,
            @RequestParam(required = false) String result,   // "ok"|"ng" -> quality "OK"/"NG"
            Pageable pageable) {
        // Arrival "Kết quả" is OK/NG only (no WARN — that's measurement-derived). An unknown value
        // is treated as "no filter" rather than a 400, since this column is free-text in the source.
        String quality = result == null ? null : result.trim().toUpperCase(Locale.ROOT);
        if (quality != null && !quality.equals("OK") && !quality.equals("NG")) quality = null;
        Page<com.smtv.dashboard.iqc.api.dto.IqcArrivalDto> page =
            arrivalQueryService.list(month, supplierId, componentId, quality, pageable);
        return ApiEnvelope.ok(page.getContent(), PageMeta.of(page));
    }

    @GetMapping("/lots/{id}")
    public ApiEnvelope<IqcLotDetailDto> detail(@PathVariable Long id) {
        return ApiEnvelope.ok(query.lotDetail(id));
    }

    /** Customer-facing per-lot Excel report. Raw bytes, NOT an ApiEnvelope — same documented
     *  exception to the envelope rule as AttachmentController.download. */
    @GetMapping("/lots/{id}/export")
    public ResponseEntity<Resource> exportLot(@PathVariable Long id) {
        IqcLotExportService.ExportFile f = exportService.export(id);
        String encoded = URLEncoder.encode(f.filename(), StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION,
                "attachment; filename=\"" + f.filename() + "\"; filename*=UTF-8''" + encoded)
            .contentType(MediaType.parseMediaType(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
            .body(new ByteArrayResource(f.bytes()));
    }

    @GetMapping("/lots/{id}/dimensions/{dimensionId}/spc")
    public ApiEnvelope<SpcResult> spc(
            @PathVariable Long id, @PathVariable Long dimensionId,
            @RequestParam(defaultValue = "0") int bins,
            @RequestParam(required = false) String side) {
        return ApiEnvelope.ok(spcService.forLotDimension(id, dimensionId, bins, parseSide(side)));
    }

    /** All SPC-selectable dimensions for a component across ALL its lots — feeds the SPC
     *  "VỊ TRÍ · MỤC ĐO" dropdown so it lists every measured position, not just the newest lot's. */
    @GetMapping("/spc-dimensions")
    public ApiEnvelope<java.util.List<com.smtv.dashboard.iqc.api.dto.IqcSpcDimensionDto>> spcDimensions(
            @RequestParam Long componentId) {
        return ApiEnvelope.ok(spcService.dimensionsForComponent(componentId));
    }

    /** Distinct measured cavities (CAV-mode) for a component — feeds the SPC "CAV" filter dropdown so
     *  the charts can be narrowed to a single cavity's measurements. Empty for LOTNO-mode components. */
    @GetMapping("/spc-cavities")
    public ApiEnvelope<java.util.List<Integer>> spcCavities(@RequestParam Long componentId) {
        return ApiEnvelope.ok(spcService.cavitiesForComponent(componentId));
    }

    @GetMapping("/recent-dimensions")
    public ApiEnvelope<java.util.List<com.smtv.dashboard.iqc.api.dto.RecentDimensionDto>> recentDimensions(
            @RequestParam(defaultValue = "5") int limit) {
        return ApiEnvelope.ok(recentService.latest(limit));
    }

    @GetMapping("/trend")
    public ApiEnvelope<MeasurementTrendDto> trend(
            @RequestParam Long componentId,
            @RequestParam Long dimensionId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "3") int lotCount,
            @RequestParam(required = false) String side,
            @RequestParam(required = false) Integer cav) {
        return ApiEnvelope.ok(
            trendService.forDimension(componentId, dimensionId, from, to, lotCount, parseSide(side), cav));
    }

    /** Cross-lot SPC trend (per-lot mean + Cpk over the dimension's history) for the X̄ and
     *  Cpk-over-time charts. Optional {@code from}/{@code to} bound the inspection-date range so the FE
     *  can chart a specific period; {@code lotCount} caps how many recent lots within the range load. */
    @GetMapping("/spc-trend")
    public ApiEnvelope<SpcTrendDto> spcTrend(
            @RequestParam Long componentId,
            @RequestParam Long dimensionId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "30") int lotCount,
            @RequestParam(required = false) String side,
            @RequestParam(required = false) Integer cav) {
        return ApiEnvelope.ok(
            spcTrendService.forDimension(componentId, dimensionId, from, to, lotCount, parseSide(side), cav));
    }

    @GetMapping("/initial-evaluations")
    public ApiEnvelope<List<InitialEvalSummaryDto>> initialEvaluations(
            @RequestParam(required = false) Long supplierId,
            @RequestParam(required = false) String component,
            Pageable pageable) {
        Page<InitialEvalSummaryDto> page = initialEvalService.list(supplierId, component, pageable);
        return ApiEnvelope.ok(page.getContent(), PageMeta.of(page));
    }

    @GetMapping("/initial-evaluations/{id}")
    public ApiEnvelope<InitialEvalDetailDto> initialEvaluationDetail(@PathVariable Long id) {
        return ApiEnvelope.ok(initialEvalService.detail(id));
    }

    /** Parse the optional {@code side} param ("min"/"max", case-insensitive); default MAX, invalid → 400. */
    private static MeasureSide parseSide(String raw) {
        if (raw == null || raw.isBlank()) return MeasureSide.MAX;
        return Enums.parse(MeasureSide.class, raw.trim().toUpperCase(Locale.ROOT), "side");
    }

    @GetMapping("/lots/{id}/source-check")
    public ApiEnvelope<SourceCheckDto> sourceCheck(@PathVariable Long id) {
        return ApiEnvelope.ok(maintenance.check(id));
    }

    @PostMapping("/lots/{id}/reingest")
    @PreAuthorize("hasAnyRole('ADMIN','QC_MANAGER','OPERATOR')")
    public ApiEnvelope<ReingestResultDto> reingest(@PathVariable Long id, @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(maintenance.reingest(id, claims.userId()));
    }

    @DeleteMapping("/lots/{id}/source")
    @PreAuthorize("hasAnyRole('ADMIN','QC_MANAGER','OPERATOR')")
    public ApiEnvelope<PruneResultDto> prune(@PathVariable Long id, @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(maintenance.prune(id, claims.userId()));
    }

    @PostMapping("/lots/{id}/dimensions/{dimId}/sync-master")
    @PreAuthorize("hasAnyRole('ADMIN','QC_MANAGER','OPERATOR')")
    public ApiEnvelope<SyncResultDto> syncMaster(@PathVariable Long id, @PathVariable Long dimId,
                                                 @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(maintenance.syncMaster(id, dimId, claims.userId()));
    }
}
