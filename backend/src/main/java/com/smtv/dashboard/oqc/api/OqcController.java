package com.smtv.dashboard.oqc.api;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.iqc.api.dto.MeasurementTrendDto;
import com.smtv.dashboard.oqc.entity.OqcResultFilter;
import com.smtv.dashboard.iqc.stats.SpcResult;
import com.smtv.dashboard.oqc.api.dto.OqcComponentOptionDto;
import com.smtv.dashboard.oqc.api.dto.OqcDimensionSummaryDto;
import com.smtv.dashboard.oqc.api.dto.OqcLotDetailDto;
import com.smtv.dashboard.oqc.api.dto.OqcLotSummaryDto;
import com.smtv.dashboard.oqc.api.dto.OqcProductOptionDto;
import com.smtv.dashboard.oqc.api.dto.OqcRecentMeasurementDto;
import com.smtv.dashboard.oqc.api.dto.OqcSpcSeriesDto;
import com.smtv.dashboard.oqc.export.OqcLotExportService;
import com.smtv.dashboard.oqc.query.OqcQueryService;
import com.smtv.dashboard.oqc.query.OqcRecentMeasurementService;
import com.smtv.dashboard.oqc.query.OqcSpcSeriesService;
import com.smtv.dashboard.oqc.query.OqcSpcService;
import com.smtv.dashboard.oqc.query.OqcTrendService;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Locale;

/** OQC lots read API ({@code /api/oqc}). Reads are authenticated (any role). VIEW-ONLY — no verify (D-OQC-4). */
@RestController
@RequestMapping("/api/oqc")
public class OqcController {

    private final OqcQueryService query;
    private final OqcTrendService trendService;
    private final OqcSpcService spcService;
    private final OqcSpcSeriesService spcSeriesService;
    private final OqcRecentMeasurementService recentService;
    private final OqcLotExportService exportService;

    public OqcController(OqcQueryService query, OqcTrendService trendService,
                         OqcSpcService spcService, OqcSpcSeriesService spcSeriesService,
                         OqcRecentMeasurementService recentService,
                         OqcLotExportService exportService) {
        this.query = query;
        this.trendService = trendService;
        this.spcService = spcService;
        this.spcSeriesService = spcSeriesService;
        this.recentService = recentService;
        this.exportService = exportService;
    }

    @GetMapping("/lots")
    public ApiEnvelope<List<OqcLotSummaryDto>> list(
            @RequestParam(required = false) Long componentId,
            @RequestParam(required = false) String partNo,
            @RequestParam(required = false) String model,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) Long lineId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String result,
            Pageable pageable) {
        // The user-facing "Đánh giá" contract is lowercase (result=ok|ng|warn); normalise to the enum's
        // upper-case constant names before parsing so an unknown value yields a clean 400, not a 500
        // (matches IqcController + the codebase's string-param convention).
        String resultNormalized = result == null ? null : result.toUpperCase(Locale.ROOT);
        OqcResultFilter resultFilter = Enums.parse(OqcResultFilter.class, resultNormalized, "result");
        // The repository query carries its own ORDER BY (inspection_date DESC, id DESC). Strip any
        // client-supplied sort so Spring Data does not append a second ORDER BY → invalid SQL / 500.
        Pageable unsorted = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize());
        Page<OqcLotSummaryDto> page = query.listLots(componentId, partNo, model, customerId, lineId, from, to, resultFilter, unsorted);
        return ApiEnvelope.ok(page.getContent(), PageMeta.of(page));
    }

    @GetMapping("/lots/{id}")
    public ApiEnvelope<OqcLotDetailDto> detail(@PathVariable Long id) {
        return ApiEnvelope.ok(query.lotDetail(id));
    }

    /** Customer-facing per-lot Excel report. Raw bytes, NOT an ApiEnvelope — same documented
     *  exception to the envelope rule as IqcController.exportLot / AttachmentController.download. */
    @GetMapping("/lots/{id}/export")
    public ResponseEntity<Resource> exportLot(@PathVariable Long id) {
        OqcLotExportService.ExportFile f = exportService.export(id);
        String encoded = URLEncoder.encode(f.filename(), StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION,
                "attachment; filename=\"" + f.filename() + "\"; filename*=UTF-8''" + encoded)
            .contentType(MediaType.parseMediaType(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
            .body(new ByteArrayResource(f.bytes()));
    }

    @GetMapping("/trend")
    public ApiEnvelope<MeasurementTrendDto> trend(
            @RequestParam Long componentId,
            @RequestParam Long dimensionId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "3") int lotCount) {
        return ApiEnvelope.ok(trendService.forDimension(componentId, dimensionId, from, to, lotCount));
    }

    /** Components that actually have OQC lots — scopes the OQC component selectors to OQC data, so
     *  they never list IQC-only components (and the SPC pane defaults to a component with OQC data). */
    @GetMapping("/components")
    public ApiEnvelope<List<OqcComponentOptionDto>> components() {
        return ApiEnvelope.ok(query.listComponentsWithData());
    }

    /** ACTIVE {@code oqc_products} registry rows — the source for the lots-list "Mã linh kiện" filter
     *  (every whitelisted product, labelled {@code componentCode — customerPartCode}), distinct from
     *  {@code /components} (which is scoped to components with lots and drives the SPC selector). */
    @GetMapping("/products")
    public ApiEnvelope<List<OqcProductOptionDto>> products() {
        return ApiEnvelope.ok(query.listProductOptions());
    }

    /** SPC dimension selector: numeric/toleranced drawing dimensions of a component. */
    @GetMapping("/components/{componentId}/dimensions")
    public ApiEnvelope<List<OqcDimensionSummaryDto>> dimensions(@PathVariable Long componentId) {
        return ApiEnvelope.ok(query.listSpcDimensions(componentId));
    }

    /** Pooled SPC (histogram + Cp/Cpk/mean/σ) over all in-scope lots for a component+dimension. */
    @GetMapping("/components/{componentId}/dimensions/{dimensionId}/spc")
    public ApiEnvelope<SpcResult> spc(
            @PathVariable Long componentId,
            @PathVariable Long dimensionId,
            @RequestParam(defaultValue = "month") String scope,
            @RequestParam(required = false) String month,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "9") int bins) {
        Window w = resolveWindow(scope, month, from, to);
        return ApiEnvelope.ok(spcService.forLotDimensionInScope(componentId, dimensionId, w.from(), w.to(), bins));
    }

    /** Per-lot X̄/Cpk timeline for the control charts (empty lots when &lt; 2 numeric lots). */
    @GetMapping("/components/{componentId}/dimensions/{dimensionId}/spc/series")
    public ApiEnvelope<OqcSpcSeriesDto> spcSeries(
            @PathVariable Long componentId,
            @PathVariable Long dimensionId,
            @RequestParam(defaultValue = "month") String scope,
            @RequestParam(required = false) String month,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        Window w = resolveWindow(scope, month, from, to);
        return ApiEnvelope.ok(spcSeriesService.forDimensionInScope(componentId, dimensionId, w.from(), w.to()));
    }

    /** OQC "Đo mới nhất" live feed: recent numeric samples, de-duped per (lot, dimension). */
    @GetMapping("/recent-measurements")
    public ApiEnvelope<List<OqcRecentMeasurementDto>> recentMeasurements(
            @RequestParam(defaultValue = "30") int limit) {
        return ApiEnvelope.ok(recentService.latest(limit));
    }

    /** A resolved inspection-date window; either bound may be null (open range). */
    private record Window(LocalDate from, LocalDate to) {}

    /**
     * Resolves the SPC date window server-side (decision §1, Rule 5):
     *  - explicit {@code from}/{@code to} (either present) always win → that arbitrary range. This is
     *    how the FE range picker (Tất cả / Tháng này / 3·6·12 tháng / Tùy chọn) drives the window,
     *    mirroring the IQC SPC trend endpoints.
     *  - {@code month=YYYY-MM} (when present) → that calendar month.
     *  - {@code scope=all} → null window (no date bound).
     *  - {@code scope=month} (default) → the current calendar month ({@code YearMonth.now()}).
     */
    private Window resolveWindow(String scope, String month, LocalDate from, LocalDate to) {
        if (from != null || to != null) {
            return new Window(from, to);
        }
        if (month != null && !month.isBlank()) {
            YearMonth ym = YearMonth.parse(month.trim());
            return new Window(ym.atDay(1), ym.atEndOfMonth());
        }
        if ("all".equalsIgnoreCase(scope)) {
            return new Window(null, null);
        }
        YearMonth ym = YearMonth.now();
        return new Window(ym.atDay(1), ym.atEndOfMonth());
    }
}
