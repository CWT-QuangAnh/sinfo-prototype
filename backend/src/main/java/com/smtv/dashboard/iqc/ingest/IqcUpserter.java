package com.smtv.dashboard.iqc.ingest;

import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.iqc.entity.IqcDefect;
import com.smtv.dashboard.iqc.entity.IqcDimensionResult;
import com.smtv.dashboard.iqc.entity.IqcLot;
import com.smtv.dashboard.iqc.entity.IqcLotStatus;
import com.smtv.dashboard.iqc.entity.IqcMeasurement;
import com.smtv.dashboard.iqc.entity.ToleranceSource;
import com.smtv.dashboard.iqc.ingest.model.ParsedDefect;
import com.smtv.dashboard.iqc.ingest.model.ParsedDimension;
import com.smtv.dashboard.iqc.ingest.model.ParsedMeasurement;
import com.smtv.dashboard.iqc.ingest.model.ParsedMeasurementFile;
import com.smtv.dashboard.iqc.repository.IqcDefectRepository;
import com.smtv.dashboard.iqc.repository.IqcDimensionResultRepository;
import com.smtv.dashboard.iqc.ingest.excel.ToleranceParser;
import com.smtv.dashboard.iqc.ingest.gate.IqcComponentRegistryGate;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.iqc.repository.IqcMeasurementRepository;
import com.smtv.dashboard.iqc.stats.PairValues;
import com.smtv.dashboard.iqc.stats.SpecVerdictEvaluator;
import com.smtv.dashboard.master.component.entity.ComponentStatus;
import com.smtv.dashboard.master.component.repository.ComponentRepository;
import com.smtv.dashboard.master.dimension.entity.DimensionStatus;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.entity.SupplierStatus;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** Idempotently writes one parsed measurement file into iqc_lots + iqc_measurements (raw values)
 *  + iqc_dimension_results (per-dimension verdict computed from the samples via
 *  {@link SpecVerdictEvaluator}, falling back to the sheet glyph when the dimension has no
 *  tolerance window — this supersedes D-IQC-1, which took the glyph verbatim). */
@Component
public class IqcUpserter {

    private static final Logger log = LoggerFactory.getLogger(IqcUpserter.class);
    private static final String SRC = "IQC";

    private final IqcLotRepository lotRepo;
    private final IqcMeasurementRepository measRepo;
    private final IqcDimensionResultRepository dimResultRepo;
    private final IqcDefectRepository defectRepo;
    private final ComponentRepository componentRepo;
    private final SupplierRepository supplierRepo;
    private final DrawingDimensionRepository drawingDimRepo;
    private final IqcDimensionResolver dimResolver;
    private final IqcComponentRegistryGate registryGate;

    public IqcUpserter(IqcLotRepository lotRepo, IqcMeasurementRepository measRepo,
                       IqcDimensionResultRepository dimResultRepo, IqcDefectRepository defectRepo,
                       ComponentRepository componentRepo, SupplierRepository supplierRepo,
                       DrawingDimensionRepository drawingDimRepo, IqcDimensionResolver dimResolver,
                       IqcComponentRegistryGate registryGate) {
        this.lotRepo = lotRepo; this.measRepo = measRepo; this.dimResultRepo = dimResultRepo;
        this.defectRepo = defectRepo;
        this.componentRepo = componentRepo; this.supplierRepo = supplierRepo;
        this.drawingDimRepo = drawingDimRepo; this.dimResolver = dimResolver;
        this.registryGate = registryGate;
    }

    /** The tolerance window one dimension is graded against, and where it came from (V70). */
    private record GradingWindow(BigDecimal min, BigDecimal max, ToleranceSource source) {
        static final GradingWindow NONE = new GradingWindow(null, null, ToleranceSource.NONE);
    }

    /**
     * Pick the window to grade a dimension by: THIS FILE's own tolerance cell first.
     *
     * <p>The customer types the tolerance into every measurement workbook and re-saves the file when
     * the drawing changes. Grading against the component-level {@code drawing_dimensions} row — shared
     * by every lot of that component — silently ignores that edit, because a code already in master is
     * never re-specced (see {@link #autoProvisionDimensions}). Reading the spec off the file makes each
     * lot self-contained: re-saving one workbook re-grades that lot and no other.
     *
     * <p>The curated master window remains the fallback for a cell the parser cannot read ("Ngoại
     * quan", odd notations); with neither, the caller drops to the sheet's hand-typed glyph.
     */
    private static GradingWindow gradingWindow(ParsedDimension d, DrawingDimension master) {
        Optional<ToleranceParser.Window> win = IqcDimensionSpec.fileWindow(d);
        if (win.isPresent()) {
            return new GradingWindow(win.get().min(), win.get().max(), ToleranceSource.FILE);
        }
        if (master != null && master.getToleranceMin() != null && master.getToleranceMax() != null) {
            return new GradingWindow(master.getToleranceMin(), master.getToleranceMax(),
                ToleranceSource.MASTER);
        }
        return GradingWindow.NONE;
    }

    /** Map the sheet's "Đánh Giá" glyph to a verdict. Fallback only — used when the dimension
     *  cannot be graded from its samples (see {@link #computedVerdict}).
     *  An unrecognised NON-blank glyph is logged (fail-loud) before defaulting to OK. */
    private static Judgment verdictOf(String symbol) {
        if (symbol == null) return Judgment.OK;
        String s = symbol.trim();
        if (s.isEmpty()) return Judgment.OK;
        return switch (s) {
            case "×", "x", "X", "✕", "✗" -> Judgment.NG;
            case "△", "▲", "∆", "Δ"       -> Judgment.WARN;
            case "○", "◯", "O", "o"       -> Judgment.OK;
            default -> {
                log.warn("IQC: unrecognised verdict glyph {} (U+{}) — defaulting to OK",
                        s, Integer.toHexString(s.codePointAt(0)).toUpperCase());
                yield Judgment.OK;
            }
        };
    }

    @Transactional
    public List<IqcUpsertStats> upsert(ParsedMeasurementFile f, String sourceFilePath, Long etlRunId) {
        if (!registryGate.isRegistered(f.drawingCode(), f.supplierName())) {
            log.info("IQC: ({}, {}) not in component registry — skipping file {}",
                f.drawingCode(), f.supplierName(), sourceFilePath);
            return List.of();
        }
        Long supplierId = resolveOrCreateSupplier(f.supplierName(), sourceFilePath);
        if (supplierId == null) {
            log.warn("IQC: blank supplier name — skipping file {}", sourceFilePath);
            return List.of();
        }
        // Master-first by default, but the restructured share carries files for components not yet in
        // master — auto-provision the component + its drawing dimensions from the sheet so the data lands.
        Long componentId = componentRepo.findByCode(f.drawingCode()).map(c -> c.getId()).orElse(null);
        if (componentId == null) {
            if (f.drawingCode() == null || f.drawingCode().isBlank()) {
                log.warn("IQC: blank drawing code — skipping file {}", sourceFilePath);
                return List.of();
            }
            componentId = autoProvisionComponent(f, supplierId, sourceFilePath);
        }
        // Provision any sheet position missing from master — for new AND existing components — so a newly
        // appearing or newly-parseable dimension (e.g. a "φ"-prefixed diameter) lands instead of being skipped.
        int newDims = autoProvisionDimensions(componentId, f);
        if (newDims > 0) log.info("IQC: provisioned {} new dimension(s) for {} from {}",
            newDims, f.drawingCode(), sourceFilePath);

        // One inspection event per (component, inspection_date): the whole file lands in a single lot,
        // whether the sheet is CAV-mode (#cavity in col A, one G16 lot) or LOTNO-mode (per-row lot
        // numbers). The user confirmed each component is inspected once per day, so the sheet's LOT NO.
        // cell is kept only as a label (lot_no), not a key. fallbackLot anchors per-sample natural keys
        // so LOTNO-mode rows stay distinct even though they all share the one lot record.
        String fallbackLot = f.lotNos().isEmpty() ? "UNKNOWN" : f.lotNos().get(0);
        String lotLabel = f.lotNos().isEmpty() ? fallbackLot : String.join(",", f.lotNos());
        if (lotLabel.length() > 255) lotLabel = lotLabel.substring(0, 255);  // lot_no is varchar(255)

        return List.of(upsertFile(f, componentId, supplierId, lotLabel, fallbackLot, sourceFilePath, etlRunId));
    }

    private IqcUpsertStats upsertFile(ParsedMeasurementFile f, Long componentId, Long supplierId,
            String lotLabel, String fallbackLot, String sourceFilePath, Long etlRunId) {
        int skipped = 0;

        List<IqcMeasurement> rows = new ArrayList<>();
        // (natural_key, inspection_date) is a unique index; two source rows that reduce to the same
        // natural key (e.g. a repeated dimension row in the sheet) would make saveAll throw a
        // duplicate-key violation and roll back the WHOLE file. De-dup first-wins, mirroring the
        // dimensions loop below, so one bad pair no longer drops every measurement in the file.
        Set<String> seenKeys = new HashSet<>();
        for (ParsedMeasurement pm : f.measurements()) {
            Long dimId = dimResolver.resolve(componentId, pm.dimensionCode())
                .map(IqcDimensionResolver.Resolved::drawingDimId).orElse(null);
            if (dimId == null) { skipped++; continue; }
            IqcMeasurement m = new IqcMeasurement();
            m.setDrawingDimId(dimId);
            m.setCavityNo(pm.cavityNo());
            m.setMeasureSeq(pm.measureSeq());
            m.setInspectionDate(f.inspectionDate());
            // Persist the per-sample lot (LOTNO mode) so the detail matrix can show each row's own lot
            // rather than the aggregate CSV. Null in CAV mode.
            m.setLotNo(pm.lotNo());
            String lotForKey = pm.lotNo() != null ? pm.lotNo() : fallbackLot;
            m.setNaturalKey(String.join("#", SRC, f.drawingCode(), lotForKey,
                pm.dimensionCode(), String.valueOf(pm.cavityNo()), String.valueOf(pm.measureSeq())));
            if (!seenKeys.add(m.getNaturalKey())) { skipped++; continue; }
            if (pm.value() != null) {
                m.setValue(pm.value());
                m.setSourceRowHash(sha256(m.getNaturalKey() + "|" + pm.value().toPlainString()));
            } else {
                // text branch: value_text carries the raw cell string; hash it directly (DEV-4).
                m.setValueText(pm.valueText());
                m.setSourceRowHash(sha256(m.getNaturalKey() + "|" + pm.valueText()));
            }
            rows.add(m);
        }

        // Per-dimension verdict is COMPUTED from this file's own samples against the drawing
        // tolerance (the customer's 80%-window standard), not copied from the sheet glyph. Group
        // the samples we just built by dimension, and batch-load the tolerance windows they need.
        Map<Long, List<IqcMeasurement>> samplesByDim = new HashMap<>();
        for (IqcMeasurement m : rows) {
            // Gradeable points only: a numeric reading, or a "min/max" cell ("10.19/10.21") — one point
            // measured twice, judged on both readings. Visual "OK"/"NG" text yields nothing.
            if (m.getValue() == null && !PairValues.isPair(m.getValueText())) continue;
            samplesByDim.computeIfAbsent(m.getDrawingDimId(), k -> new ArrayList<>()).add(m);
        }
        Map<Long, DrawingDimension> specByDim = new HashMap<>();
        for (DrawingDimension dd : drawingDimRepo.findAllById(samplesByDim.keySet())) {
            specByDim.put(dd.getId(), dd);
        }
        // Dims that have at least one parsed sample (numeric or text). The glyph fallback is only
        // trusted for these: on a column with no readings at all the sheet's "Đánh Giá" formula
        // degenerates (MAX/MIN read the text "-") and renders ×, which is an artifact of the empty
        // column, not an inspector verdict.
        Set<Long> dimsWithSamples = new HashSet<>();
        for (IqcMeasurement m : rows) dimsWithSamples.add(m.getDrawingDimId());

        List<IqcDimensionResult> dimRows = new ArrayList<>();
        int ok = 0, ng = 0, warn = 0;
        Set<String> seen = new HashSet<>();
        for (ParsedDimension d : f.dimensions()) {
            if (!seen.add(d.code())) continue;
            Long dimId = dimResolver.resolve(componentId, d.code())
                .map(IqcDimensionResolver.Resolved::drawingDimId).orElse(null);
            if (dimId == null) continue;
            GradingWindow gw = gradingWindow(d, specByDim.get(dimId));
            // Each point is graded by the rule its own format carries — a scalar against the 80% window,
            // a min/max pair binary against [GHD, GHT] — then the worst point sets the column's verdict.
            Judgment v = SpecVerdictEvaluator.worst(
                samplesByDim.getOrDefault(dimId, List.of()).stream()
                    .map(m -> SpecVerdictEvaluator.evaluateSample(
                        m.getValue(), m.getValueText(), gw.min(), gw.max()))
                    .toList());
            if (v == null) {
                if (!dimsWithSamples.contains(dimId)) continue; // not measured in this file — no verdict
                v = verdictOf(d.verdictSymbol());
            }
            switch (v) { case NG -> ng++; case WARN -> warn++; default -> ok++; }
            IqcDimensionResult dr = new IqcDimensionResult();
            dr.setDrawingDimId(dimId);
            dr.setVerdict(v);
            dr.setVerdictSymbol(d.verdictSymbol());
            dr.setDimensionName(d.name());
            dr.setToleranceRaw(d.toleranceRaw());
            dr.setToleranceMin(gw.min());
            dr.setToleranceMax(gw.max());
            dr.setToleranceSource(gw.source());
            dr.setSheetPage(d.page());
            dimRows.add(dr);
        }

        String headerSig = String.join("|",
            // Ngày KT (H7) is file content like any other header cell: an inspector who only fixes the
            // date must NOT land on the "unchanged" fast path, or the lot would keep the old date.
            String.valueOf(f.inspectionDate()),
            nz(f.rev()), nz(f.partName()), String.valueOf(f.lotQuantity()), String.valueOf(f.sampleQuantity()),
            nz(f.aql()), nz(f.inspectionLevel()), nz(f.inspectionAdjustment()), nz(f.roomTemperature()),
            nz(f.rohs()), nz(f.inspectorName()), nz(f.approverName()), nz(f.confirmerName()),
            String.join(",", f.lotNos()), String.valueOf(f.overflowSheetCount()), nz(f.finalVerdict()),
            nz(f.distinction()));
        String defectSig = f.defects().stream()
            .map(x -> x.ordinal() + ":" + nz(x.position()) + ":" + x.code() + ":" + x.count()
                + ":" + nz(x.phenomenon()) + ":" + x.sheetPage())
            .reduce("", String::concat);
        String fileHash = sha256(
            rows.stream().map(IqcMeasurement::getSourceRowHash).reduce("", String::concat)
            + "|" + dimRows.stream().map(d -> d.getDrawingDimId() + "=" + d.getVerdict() + ":" + d.getVerdictSymbol()
                + ":" + nz(d.getDimensionName()) + ":" + nz(d.getToleranceRaw()) + ":" + d.getSheetPage()
                // The window graded against is lot content too: a corrected master must re-grade a
                // MASTER-sourced lot even when its verdict happens not to change.
                + ":" + plain(d.getToleranceMin()) + "~" + plain(d.getToleranceMax()) + ":" + d.getToleranceSource())
                .reduce("", String::concat)
            + "|" + headerSig + "|" + defectSig);

        IqcLot lot = resolveLot(componentId, f.inspectionDate(), sourceFilePath);
        if (lot != null && fileHash.equals(lot.getSourceRowHash())) {
            return new IqcUpsertStats(lot.getId(), true, 0, lot.getOkCount(), lot.getNgCount(),
                lot.getWarnCount(), skipped, fileHash);
        }

        if (lot == null) {
            lot = new IqcLot();
            lot.setComponentId(componentId);
        }
        lot.setInspectionDate(f.inspectionDate());
        lot.setLotNo(lotLabel);
        lot.setSupplierId(supplierId);
        lot.setReportNo(f.reportNo());
        lot.setInspectionMode(f.mode().name());
        lot.setRev(f.rev());
        lot.setPartName(f.partName());
        lot.setLotQuantity(f.lotQuantity());
        lot.setSampleQuantity(f.sampleQuantity());
        lot.setAql(f.aql());
        lot.setInspectionLevel(f.inspectionLevel());
        lot.setInspectionAdjustment(f.inspectionAdjustment());
        lot.setDistinction(f.distinction());
        lot.setRoomTemperature(f.roomTemperature());
        lot.setRohs(f.rohs());
        lot.setInspectorName(f.inspectorName());
        lot.setApproverName(f.approverName());
        lot.setConfirmerName(f.confirmerName());
        lot.setLotNos(String.join(",", f.lotNos()));
        lot.setOverflowSheetCount(f.overflowSheetCount());
        lot.setSourceFilePath(sourceFilePath);
        lot.setSourceRowHash(fileHash);
        lot.setEtlRunId(etlRunId);
        lot.setTotalMeasurements(rows.size());
        lot.setOkCount(ok);
        lot.setNgCount(ng);
        lot.setWarnCount(warn);
        lot.setStatus(status(ok + ng + warn, ng));
        lot.setFinalVerdict(f.finalVerdict()); // inspector's checkbox; null → UI falls back to status
        lot = lotRepo.save(lot);

        measRepo.deleteByIqcLotId(lot.getId());
        for (IqcMeasurement m : rows) m.setIqcLotId(lot.getId());
        measRepo.saveAll(rows);

        dimResultRepo.deleteByIqcLotId(lot.getId());
        for (IqcDimensionResult dr : dimRows) dr.setIqcLotId(lot.getId());
        dimResultRepo.saveAll(dimRows);

        // Authoritative defect log (G1) — report-level table, attached to each lot of the report.
        defectRepo.deleteByIqcLotId(lot.getId());
        List<IqcDefect> defectRows = new ArrayList<>();
        for (ParsedDefect pd : f.defects()) {
            IqcDefect e = new IqcDefect();
            e.setIqcLotId(lot.getId());
            e.setOrdinal(pd.ordinal());
            e.setPosition(pd.position());
            e.setSpecRaw(pd.specRaw());
            e.setPhenomenon(pd.phenomenon());
            e.setCode(pd.code());
            e.setScope(pd.scope());
            e.setDefectCount(pd.count());
            e.setSheetPage(pd.sheetPage());
            defectRows.add(e);
        }
        defectRepo.saveAll(defectRows);

        return new IqcUpsertStats(lot.getId(), false, rows.size(), ok, ng, warn, skipped, fileHash);
    }

    /**
     * The lot this workbook owns — looked up by the FILE first, then by (component, inspection date).
     *
     * <p>One workbook is one inspection event: QC confirmed a path is never reused for another day, so
     * the newest content of the file always wins. When the inspector re-opens the sheet, corrects
     * "Ngày KT" (H7) and saves over it, the lot must MOVE to the new date and keep its id — detail
     * screens link by lot id. Keying on (component, date) alone missed the existing row and inserted a
     * second lot, leaving the old date behind: one component, two lots, one source file.
     *
     * <p>(component_id, inspection_date) is still unique (uk_iqc_lots), so a lot already sitting on the
     * incoming date — ingested from a DIFFERENT path — wins, and this file's own older row is dropped
     * as the duplicate; moving onto an occupied date would violate the constraint. Any extra rows of
     * the same path (duplicates this bug already produced in the field) are pruned the same way; the
     * ON DELETE CASCADE on iqc_measurements / iqc_dimension_results / iqc_defects clears their children.
     */
    private IqcLot resolveLot(Long componentId, java.time.LocalDate inspectionDate, String sourceFilePath) {
        List<IqcLot> ofFile = lotRepo.findBySourceFilePathOrderByIdAsc(sourceFilePath);
        IqcLot onDate = lotRepo.findByComponentIdAndInspectionDate(componentId, inspectionDate).orElse(null);
        IqcLot keep = onDate != null ? onDate : (ofFile.isEmpty() ? null : ofFile.get(0));
        List<IqcLot> stale = ofFile.stream()
            .filter(l -> keep == null || !l.getId().equals(keep.getId()))
            .toList();
        if (!stale.isEmpty()) {
            log.info("IQC: dropping {} superseded lot(s) {} of {} — the file now reports {}",
                stale.size(), stale.stream().map(IqcLot::getId).toList(), sourceFilePath, inspectionDate);
            lotRepo.deleteAll(stale);
        }
        return keep;
    }

    // The lot's Đánh giá is derived from the per-dimension verdicts, NOT the Excel "Đánh giá cuối
    // cùng" checkbox: any dimension NG → the lot is NG; otherwise OK (PENDING only when no dimension
    // was measured). A △ (WARN / Sát NG) dimension is not NG, so a warn-only lot reads OK.
    private IqcLotStatus status(int total, int ng) {
        if (total == 0) return IqcLotStatus.PENDING;
        return ng > 0 ? IqcLotStatus.NG : IqcLotStatus.OK;
    }

    /** Create a component (mã linh kiện) from a measurement sheet whose code is not yet in master,
     *  plus its drawing dimensions, so the file's samples can resolve and persist. Created ACTIVE and
     *  stamped (notes/drawing-no) so an admin can later recognise and curate auto-provisioned master. */
    private Long autoProvisionComponent(ParsedMeasurementFile f, Long supplierId, String sourceFilePath) {
        com.smtv.dashboard.master.component.entity.Component c =
            new com.smtv.dashboard.master.component.entity.Component();
        c.setCode(f.drawingCode());
        c.setNameVi(f.partName() != null && !f.partName().isBlank() ? f.partName() : f.drawingCode());
        c.setDrawingNo(f.drawingCode());
        c.setSupplierId(supplierId);
        c.setStatus(ComponentStatus.ACTIVE);
        Long componentId = componentRepo.save(c).getId();
        log.info("IQC: auto-provisioned component {} (id={}) from {}",
            f.drawingCode(), componentId, sourceFilePath);
        return componentId;
    }

    /**
     * Provision any drawing dimension present in the sheet but missing from master, so every position's
     * samples resolve and persist. Idempotent: codes already in master are skipped, so it is safe to run
     * on every ingest (not just at component creation) — that lets a new position appearing later, or one
     * recovered by an improved nominal/tolerance parse, get added to an existing component.
     *
     * <p>A position with a parseable numeric nominal + tolerance becomes an {@code AUTO} dimension (SPC
     * capable). A position whose "Kích thước" is non-numeric ("Ngoại quan") or whose tolerance is
     * unparseable ("Max") becomes an {@code ATTRIBUTE} dimension with a null spec — its OK/NG/text values
     * still land and show; it is simply excluded from SPC. The raw label is kept verbatim either way.
     */
    private int autoProvisionDimensions(Long componentId, ParsedMeasurementFile f) {
        java.time.LocalDate effectiveFrom =
            f.inspectionDate() != null ? f.inspectionDate() : java.time.LocalDate.now();
        // Existing master rows by code — used both to skip already-provisioned codes and to HEAL a
        // spec-less ATTRIBUTE row once a later/better file's tolerance finally parses (e.g. a
        // negative-allowance "8.568 -0.03/-0.15" that the parser once couldn't read).
        Map<String, DrawingDimension> existing = new HashMap<>();
        drawingDimRepo.findByComponent(componentId, null)
            .forEach(d -> existing.putIfAbsent(d.getDimensionCode(), d));
        Set<String> seenOnSheet = new HashSet<>();
        int changed = 0;
        for (ParsedDimension d : f.dimensions()) {
            if (d.code() == null) continue;
            if (!seenOnSheet.add(d.code())) continue; // duplicated on this sheet → provision once
            Optional<ToleranceParser.Window> win = IqcDimensionSpec.fileWindow(d);
            // For a "MAX" one-sided spec the cell value is the UPPER limit, not a target — the design
            // target is 0 (the deviation ideal). Record nominal 0 so the chip/run-chart centre on it,
            // never the limit. Every other form keeps the cell value as its nominal.
            java.math.BigDecimal specNominal = IqcDimensionSpec.specNominal(d);

            DrawingDimension present = existing.get(d.code());
            if (present != null) {
                // Heal a spec-less ATTRIBUTE row now that a numeric window is available; never touch a
                // row that already carries a spec (auto-derived earlier or hand-curated in master).
                if (win.isPresent() && present.getToleranceMin() == null
                        && "ATTRIBUTE".equals(present.getDimensionType())) {
                    IqcDimensionSpec.applySpec(present, specNominal, win.get());
                    drawingDimRepo.save(present);
                    changed++;
                }
                continue;
            }

            DrawingDimension dd = new DrawingDimension();
            dd.setComponentId(componentId);
            dd.setDimensionCode(d.code());
            dd.setNominalRaw(d.nominalRaw());
            if (win.isPresent()) {
                IqcDimensionSpec.applySpec(dd, specNominal, win.get());
            } else {
                dd.setDimensionType("ATTRIBUTE"); // visual/text position — no numeric SPC window
            }
            dd.setEffectiveFrom(effectiveFrom);
            dd.setStatus(DimensionStatus.ACTIVE);
            dd.setNotes("auto từ file đo IQC");
            drawingDimRepo.save(dd);
            existing.put(d.code(), dd); // guard a second column with the same code later on this sheet
            changed++;
        }
        return changed;
    }

    /** Resolve the supplier, auto-provisioning one from the sheet's display name (H3) when it is not
     *  yet in master. The display name is normalised into a code (diacritics stripped, non-alnum →
     *  {@code _}) so a sheet's "FUJI PLA" reuses an existing {@code FUJI_PLA} master row instead of
     *  duplicating it; genuinely new names create a new ACTIVE supplier. Blank name → null (skip). */
    private Long resolveOrCreateSupplier(String name, String sourceFilePath) {
        Long existing = resolveSupplier(name);
        if (existing != null) return existing;
        if (name == null || name.isBlank()) return null;
        String code = supplierCode(name);
        Optional<Long> byNormalizedCode = supplierRepo.findByCode(code).map(s -> s.getId());
        if (byNormalizedCode.isPresent()) return byNormalizedCode.get();
        Supplier s = new Supplier();
        s.setCode(code);
        s.setNameVi(name.trim());
        s.setStatus(SupplierStatus.ACTIVE);
        Long id = supplierRepo.save(s).getId();
        log.info("IQC: auto-provisioned supplier {} (code={}, id={}) from {}", name, code, id, sourceFilePath);
        return id;
    }

    /** Match supplier by code first, then exact name_vi, then name_ja (some sheets label the supplier
     *  in Japanese) — existence only; creation still routes name into name_vi. */
    private Long resolveSupplier(String nameOrCode) {
        if (nameOrCode == null) return null;
        Optional<Long> byCode = supplierRepo.findByCode(nameOrCode).map(s -> s.getId());
        if (byCode.isPresent()) return byCode.get();
        Optional<Long> byNameVi = supplierRepo.findByNameVi(nameOrCode).map(s -> s.getId());
        if (byNameVi.isPresent()) return byNameVi.get();
        return supplierRepo.findByNameJaTrimIgnoreCase(nameOrCode).map(s -> s.getId()).orElse(null);
    }

    /** Normalise a supplier display name into a stable uppercase code (≤50 chars): strip diacritics,
     *  collapse runs of non-alphanumeric to a single underscore, trim edge underscores. */
    private static String supplierCode(String name) {
        String deDup = name.replace('Đ', 'D').replace('đ', 'd');   // NFD won't decompose Đ/đ — map first
        String stripped = Normalizer.normalize(deDup, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        String code = stripped.toUpperCase().replaceAll("[^A-Z0-9]+", "_").replaceAll("^_+|_+$", "");
        if (code.isEmpty()) code = "NCC";
        return code.length() > 50 ? code.substring(0, 50) : code;
    }

    private static String nz(String s) { return s == null ? "" : s; }

    private static String plain(java.math.BigDecimal v) {
        return v == null ? "" : v.stripTrailingZeros().toPlainString();
    }

    private static String sha256(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(64);
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) { throw new IllegalStateException("SHA-256 unavailable", e); }
    }
}
