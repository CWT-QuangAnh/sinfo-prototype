package com.smtv.dashboard.oqc.ingest;

import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.master.component.entity.ComponentStatus;
import com.smtv.dashboard.master.component.repository.ComponentRepository;
import com.smtv.dashboard.master.customer.entity.Customer;
import com.smtv.dashboard.master.customer.entity.CustomerStatus;
import com.smtv.dashboard.master.customer.repository.CustomerRepository;
import com.smtv.dashboard.master.oqcproduct.entity.OqcProduct;
import com.smtv.dashboard.master.oqcproduct.repository.OqcProductRepository;
import com.smtv.dashboard.oqc.entity.OqcLot;
import com.smtv.dashboard.oqc.entity.OqcLotItem;
import com.smtv.dashboard.oqc.entity.OqcLotStatus;
import com.smtv.dashboard.oqc.entity.OqcMeasurement;
import com.smtv.dashboard.oqc.ingest.model.ParsedOqcDimension;
import com.smtv.dashboard.oqc.ingest.model.ParsedOqcFile;
import com.smtv.dashboard.oqc.ingest.model.ParsedOqcSample;
import com.smtv.dashboard.oqc.repository.OqcLotItemRepository;
import com.smtv.dashboard.oqc.repository.OqcLotRepository;
import com.smtv.dashboard.oqc.repository.OqcMeasurementRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Idempotently writes one parsed OQC file into oqc_lots + oqc_lot_items (the per-lot inspection
 *  snapshot: every File-2 item, with verdict — worst-of-samples, D-OQC-1) + oqc_measurements (raw
 *  per-sample values linked to their snapshot item). One file = one lot. */
@Component
public class OqcUpserter {

    private static final Logger log = LoggerFactory.getLogger(OqcUpserter.class);
    private static final String SRC = "OQC";

    private final OqcLotRepository lotRepo;
    private final OqcMeasurementRepository measRepo;
    private final OqcLotItemRepository lotItemRepo;
    private final ComponentRepository componentRepo;
    private final CustomerRepository customerRepo;
    private final OqcDimensionResolver dimResolver;
    private final OqcProductRepository oqcProductRepo;

    public OqcUpserter(OqcLotRepository lotRepo, OqcMeasurementRepository measRepo,
                       OqcLotItemRepository lotItemRepo, ComponentRepository componentRepo,
                       CustomerRepository customerRepo, OqcDimensionResolver dimResolver,
                       OqcProductRepository oqcProductRepo) {
        this.lotRepo = lotRepo; this.measRepo = measRepo; this.lotItemRepo = lotItemRepo;
        this.componentRepo = componentRepo; this.customerRepo = customerRepo; this.dimResolver = dimResolver;
        this.oqcProductRepo = oqcProductRepo;
    }

    /** Per-sample verdict. The inspector's evaluation glyph (the green INS.RECORD block, parsed into
     *  {@code verdict}) is authoritative when present — including numeric samples, so a △ marks the
     *  sample WARN even when the value is inside tolerance. Falls back to the value text for CHECK
     *  samples whose glyph cell is blank. */
    private static Judgment sampleVerdict(ParsedOqcSample s) {
        if (s.verdict() != null) {
            return switch (s.verdict()) {
                case "NG"   -> Judgment.NG;
                case "WARN" -> Judgment.WARN;
                default     -> Judgment.OK;
            };
        }
        if (s.valueText() == null) return Judgment.OK; // numeric with a blank glyph cell → OK
        String t = s.valueText().trim();
        return switch (t) {
            case "NG", "×", "x", "X", "✕", "✗" -> Judgment.NG;
            case "△", "▲", "∆", "Δ"            -> Judgment.WARN;
            case "OK", "○", "◯", "O", "o", ""  -> Judgment.OK;
            default -> {
                log.warn("OQC: unrecognised sample text {} — treating as OK", t);
                yield Judgment.OK;
            }
        };
    }

    /** Worst verdict across a dimension's samples by precedence NG > WARN > OK. */
    private static Judgment worst(List<ParsedOqcSample> samples) {
        Judgment v = Judgment.OK;
        for (ParsedOqcSample s : samples) {
            Judgment sv = sampleVerdict(s);
            if (sv == Judgment.NG) return Judgment.NG;
            if (sv == Judgment.WARN) v = Judgment.WARN;
        }
        return v;
    }

    @Transactional
    public OqcUpsertStats upsert(ParsedOqcFile f, String sourceFilePath, Long etlRunId) {
        // Whitelist gate — OQC meas is ingested only for products registered in oqc_products. The
        // file's AL2 customer name is unstable, so a matched registry row (not the file) is the
        // source of truth for the customer. Match: Mã linh kiện ↔ K5 (drawingCode) OR Mã phía KH ↔ K4 (partNo).
        OqcProduct reg = oqcProductRepo.findActiveByComponentCode(f.drawingCode())
            .or(() -> oqcProductRepo.findActiveByCustomerPartCode(f.partNo()))
            .orElse(null);
        if (reg == null) {
            log.info("OQC: no registry match (K5={}, K4={}) — skipping {}",
                f.drawingCode(), f.partNo(), sourceFilePath);
            return new OqcUpsertStats(null, false, 0, 0, 0, 0, 0, null);
        }
        Customer regCustomer = customerRepo.findById(reg.getCustomerId())
            .orElseThrow(() -> new IllegalStateException(
                "OQC registry row " + reg.getId() + " references missing customer " + reg.getCustomerId()));
        Long customerId = regCustomer.getId();
        Long componentId = componentRepo.findByCode(f.partNo())
            .or(() -> f.drawingCode() == null ? java.util.Optional.empty()
                : componentRepo.findByCode(f.drawingCode()))
            .map(c -> c.getId())
            .orElse(resolveComponentByDrawing(f.drawingCode()));
        if (componentId == null) {
            // OQC no longer requires the product to pre-exist in master — that skipped every file whose
            // product was never provisioned by IQC (e.g. the whole "1. TEST" D*/LY* catalogue), leaving
            // oqc_lots empty. Mirror IQC: auto-provision the component from the file so the lot persists.
            componentId = autoProvisionComponent(f, customerId, sourceFilePath);
        }
        if (componentId == null) {
            // Only unreachable-by-code files (no part-no AND no drawing) are still skipped.
            log.warn("OQC: file has no part-no or drawing code to provision a component — skipping {}",
                sourceFilePath);
            return new OqcUpsertStats(null, false, 0, 0, 0, 0, 0, null);
        }

        // The drawing key used in every natural key (drawing code preferred; part no fallback).
        String drawingKey = f.drawingCode() == null ? f.partNo() : f.drawingCode();

        // Index parsed items + their samples by source row (the stable per-item key). Each parser
        // item occupies exactly one source row, and every sample carries its item's row.
        Map<Integer, ParsedOqcDimension> dimByRow = new LinkedHashMap<>();
        for (ParsedOqcDimension d : f.dimensions()) dimByRow.put(d.row(), d);
        Map<Integer, List<ParsedOqcSample>> samplesByRow = new LinkedHashMap<>();
        for (ParsedOqcSample s : f.samples()) {
            samplesByRow.computeIfAbsent(s.row(), k -> new ArrayList<>()).add(s);
        }

        // Build one snapshot item per parsed item, in seq (then row) order. Resolve the master dim for
        // numeric (DIM) items only — for the SPC link + query-time per-sample tolerance; CHECK items
        // stay master-less. Verdict is worst-of-samples (numeric samples carry no glyph → OK: D-OQC).
        int ok = 0, ng = 0, warn = 0;
        List<ParsedOqcDimension> ordered = new ArrayList<>(dimByRow.values());
        ordered.sort(Comparator.comparingInt(ParsedOqcDimension::seq)
            .thenComparingInt(ParsedOqcDimension::row));
        List<OqcLotItem> items = new ArrayList<>();
        Map<Integer, OqcLotItem> itemByRow = new LinkedHashMap<>();
        for (ParsedOqcDimension d : ordered) {
            List<ParsedOqcSample> rowSamples = samplesByRow.getOrDefault(d.row(), List.of());
            // The master dim is keyed by GROUP + name + NOMINAL (OqcDimensionKey): the same item name
            // means two different physical features both under two different groups AND — on the
            // "Khớp nối" geometry — twice inside one group at two different nominals.
            Long dimId = "DIM".equals(d.itemType())
                ? dimResolver.resolveOrCreate(componentId, d.groupName(), d.code(),
                    d.specRaw(), f.inspectionDate()).orElse(null)
                : null;
            Judgment v = worst(rowSamples);
            switch (v) { case NG -> ng++; case WARN -> warn++; default -> ok++; }

            OqcLotItem it = new OqcLotItem();
            it.setSourceRow(d.row());
            it.setSeq(d.seq());
            it.setGroupName(d.groupName());
            it.setItemName(d.code());
            it.setSpecRaw(d.specRaw());
            it.setMethod(d.method());
            it.setItemType(d.itemType());
            it.setDrawingDimId(dimId);
            it.setVerdict(v);
            it.setVerdictSymbol(verdictSymbol(v));
            it.setNaturalKey(String.join("#", SRC, drawingKey, f.lotNo(),
                String.valueOf(d.seq()), String.valueOf(d.row())));
            it.setSourceRowHash(sha256(it.getNaturalKey() + "|" + nz(d.groupName()) + "|" + d.code()
                + "|" + nz(d.specRaw()) + "|" + nz(d.method()) + "|" + v));
            items.add(it);
            itemByRow.put(d.row(), it);
        }

        // Build measurements linked to their snapshot item (drawing_dim_id only when resolved). Built
        // in the SAME order the linking loop below iterates (ordered × samplesByRow) so the index stays
        // in lockstep — keep the two loops adjacent and do not reorder.
        List<OqcMeasurement> rows = new ArrayList<>();
        for (ParsedOqcDimension d : ordered) {
            OqcLotItem it = itemByRow.get(d.row());
            for (ParsedOqcSample s : samplesByRow.getOrDefault(d.row(), List.of())) {
                OqcMeasurement m = new OqcMeasurement();
                m.setDrawingDimId(it.getDrawingDimId());
                m.setCavityNo(0);
                m.setMeasureSeq(s.measureSeq());
                m.setInspectionDate(f.inspectionDate());
                m.setSampleVerdict(s.verdict()); // inspector's ○/△/✕ glyph (null for text/CHECK samples)
                // Per physical cell: SRC#drawing#lot#code#sourceRow#seq. The source row keeps it unique
                // (and re-ingest-stable) even when two items share a col-B name.
                m.setNaturalKey(String.join("#", SRC, drawingKey, f.lotNo(),
                    d.code(), String.valueOf(s.row()), String.valueOf(s.measureSeq())));
                // Fold the verdict glyph into the hash so a verdict-only correction busts it + re-ingests.
                if (s.value() != null) {
                    m.setValue(s.value());
                    m.setSourceRowHash(sha256(m.getNaturalKey() + "|" + s.value().toPlainString()
                        + "|" + nz(s.verdict())));
                } else {
                    m.setValueText(s.valueText());
                    m.setSourceRowHash(sha256(m.getNaturalKey() + "|" + s.valueText()));
                }
                rows.add(m);
            }
        }

        String headerSig = String.join("|",
            nz(f.modelNo()), nz(f.partName()), nz(f.customerName()),
            String.valueOf(f.quantityTotal()), nz(f.overallJudgment()),
            nz(f.inspectorName()), nz(f.approverName()),
            String.valueOf(f.shipDate()),
            String.valueOf(f.inspectionDate())); // partition key — a date-only correction MUST bust the hash
        String fileHash = sha256(
            items.stream().map(OqcLotItem::getSourceRowHash).reduce("", String::concat)
            + "|" + rows.stream().map(OqcMeasurement::getSourceRowHash).reduce("", String::concat)
            + "|" + headerSig);

        OqcLot lot = resolveLot(componentId, f.inspectionDate(), sourceFilePath);
        if (lot != null && fileHash.equals(lot.getSourceRowHash())) {
            return new OqcUpsertStats(lot.getId(), true, 0, lot.getOkCount(), lot.getNgCount(),
                lot.getWarnCount(), 0, fileHash);
        }

        if (lot == null) {
            lot = new OqcLot();
            lot.setComponentId(componentId);
        }
        // Set on every pass, not just on insert: a lot reused across a date correction must also pick
        // up the workbook's current O7 lot number and the production date derived from it.
        lot.setLotNo(f.lotNo());
        lot.setProductionDate(f.productionDate());
        lot.setCustomerId(customerId);
        lot.setInspectionDate(f.inspectionDate());
        lot.setShipDate(f.shipDate());
        lot.setQuantityTotal(f.quantityTotal());
        lot.setModelNo(f.modelNo());
        lot.setPartName(f.partName());
        lot.setPartNo(f.partNo());
        lot.setCustomerName(regCustomer.getNameVi()); // authoritative registry customer, not the unstable AL2 name
        lot.setInspectorName(f.inspectorName());
        lot.setApproverName(f.approverName());
        lot.setSourceFilePath(sourceFilePath);
        lot.setSourceRowHash(fileHash);
        lot.setEtlRunId(etlRunId);
        lot.setTotalMeasurements(rows.size());
        lot.setOkCount(ok);
        lot.setNgCount(ng);
        lot.setWarnCount(warn);
        lot.setStatus(status(f.inProgress(), f.overallJudgment(), ok + ng + warn, ng, ok, warn));
        lot = lotRepo.save(lot);

        // Delete-by-lot then re-insert. Items first so measurements can FK to them.
        measRepo.deleteByOqcLotId(lot.getId());
        lotItemRepo.deleteByOqcLotId(lot.getId());
        for (OqcLotItem it : items) it.setOqcLotId(lot.getId());
        lotItemRepo.saveAll(items); // IDENTITY ids populated in place on the same instances

        // Link each measurement to its now-persisted item id, by source row, in lockstep with `rows`.
        int mi = 0;
        for (ParsedOqcDimension d : ordered) {
            Long itemId = itemByRow.get(d.row()).getId();
            for (ParsedOqcSample s : samplesByRow.getOrDefault(d.row(), List.of())) {
                rows.get(mi++).setOqcLotItemId(itemId);
            }
        }
        for (OqcMeasurement m : rows) m.setOqcLotId(lot.getId());
        measRepo.saveAll(rows);

        return new OqcUpsertStats(lot.getId(), false, rows.size(), ok, ng, warn, 0, fileHash);
    }

    /** A8 is authoritative (D-OQC-2). Blank A8 → fall back to the computed worst-of-dimensions.
     *  A workbook marked "đang kiểm tra" ({@code inProgress}) is still under inspection → PENDING,
     *  overriding both A8 and the computed verdict. Package-private + static for direct unit testing. */
    static OqcLotStatus status(boolean inProgress, String overall, int total, int ng, int ok, int warn) {
        if (inProgress) return OqcLotStatus.PENDING;
        if (overall != null) {
            String o = overall.trim().toUpperCase();
            if (o.equals("OK")) return OqcLotStatus.OK;
            if (o.equals("NG")) return OqcLotStatus.NG;
        }
        if (total == 0) return OqcLotStatus.PENDING;
        if (ng == 0) return OqcLotStatus.OK;
        if (ok == 0 && warn == 0) return OqcLotStatus.NG;
        return OqcLotStatus.PARTIAL_OK;
    }

    private Long resolveComponentByDrawing(String drawing) {
        // Last resort: some files only carry the drawing code. The component master may key on it.
        if (drawing == null) return null;
        return componentRepo.findByCode(drawing).map(c -> c.getId()).orElse(null);
    }

    /**
     * The lot this workbook owns — looked up by the FILE first, then by (component, INS.DATE).
     *
     * <p>Mirrors {@code IqcUpserter.resolveLot}. One workbook is one inspection event: QC confirmed a
     * path is never reused for another day, so the file's newest content wins. When the inspector
     * corrects INS.DATE (AC7) in place and saves over the sheet, the lot must MOVE to the new date and
     * keep its id — detail screens link by lot id. Keying on (component, date) alone missed the row and
     * inserted a second lot, leaving the old date behind: one component, two lots, one source file.
     *
     * <p>(component_id, inspection_date) is still unique (uk_oqc_lots), so a lot already sitting on the
     * incoming date — ingested from a DIFFERENT path — wins, and this file's own older row is dropped
     * as the duplicate; moving onto an occupied date would violate the constraint and roll the ingest
     * back. Extra rows of the same path (duplicates already produced in the field) are pruned the same
     * way; ON DELETE CASCADE on oqc_measurements / oqc_lot_items clears their children.
     */
    private OqcLot resolveLot(Long componentId, java.time.LocalDate inspectionDate, String sourceFilePath) {
        List<OqcLot> ofFile = lotRepo.findBySourceFilePathOrderByIdAsc(sourceFilePath);
        OqcLot onDate = lotRepo.findByComponentIdAndInspectionDate(componentId, inspectionDate).orElse(null);
        OqcLot keep = onDate != null ? onDate : (ofFile.isEmpty() ? null : ofFile.get(0));
        List<OqcLot> stale = ofFile.stream()
            .filter(l -> keep == null || !l.getId().equals(keep.getId()))
            .toList();
        if (!stale.isEmpty()) {
            log.info("OQC: dropping {} superseded lot(s) {} of {} — the file now reports {}",
                stale.size(), stale.stream().map(OqcLot::getId).toList(), sourceFilePath, inspectionDate);
            lotRepo.deleteAll(stale);
        }
        return keep;
    }

    /** Auto-provision the component from an OQC file whose product is absent from master, mirroring the
     *  IQC upserter. Keyed on the drawing code (preferred) or part no — the SAME key resolution looks up
     *  first, so a later OQC/IQC ingest reuses this row (idempotent, no duplicate). Unlike IQC (which
     *  sets supplierId), OQC is customer-facing, so the customer is linked instead. Returns null only
     *  when the file carries neither a part no nor a drawing code — then the file is genuinely unkeyable. */
    private Long autoProvisionComponent(ParsedOqcFile f, Long customerId, String sourceFilePath) {
        String code = f.drawingCode() != null && !f.drawingCode().isBlank() ? f.drawingCode() : f.partNo();
        if (code == null || code.isBlank()) return null;
        com.smtv.dashboard.master.component.entity.Component c =
            new com.smtv.dashboard.master.component.entity.Component();
        c.setCode(code);
        c.setNameVi(f.partName() != null && !f.partName().isBlank() ? f.partName() : code);
        c.setDrawingNo(f.drawingCode());
        c.setCustomerId(customerId);
        c.setStatus(ComponentStatus.ACTIVE);
        Long id = componentRepo.save(c).getId();
        log.info("OQC: auto-provisioned component {} (id={}) from {}", code, id, sourceFilePath);
        return id;
    }

    /** Resolve the customer for a File-2 display name (AL2, e.g. "Brother Industries"): match an
     *  existing master row by code or name_vi — trimmed + case-insensitive — and auto-provision a new
     *  ACTIVE customer when none exists. Blank name → null (the lot simply has no customer). */
    private Long resolveOrCreateCustomer(String name) {
        if (name == null || name.isBlank()) return null;
        String trimmed = name.trim();
        return customerRepo.findByCodeTrimIgnoreCase(trimmed).map(Customer::getId)
            .or(() -> customerRepo.findByNameViTrimIgnoreCase(trimmed).map(Customer::getId))
            .or(() -> customerRepo.findByNameJaTrimIgnoreCase(trimmed).map(Customer::getId))
            .orElseGet(() -> createCustomer(trimmed));
    }

    private Long createCustomer(String name) {
        String code = customerCode(name);
        // Guard against a name→code collision with an existing row (e.g. two display names normalising
        // to the same code) before inserting — reuse it rather than violate the unique code.
        Optional<Long> byCode = customerRepo.findByCodeTrimIgnoreCase(code).map(Customer::getId);
        if (byCode.isPresent()) return byCode.get();
        Customer c = new Customer();
        c.setCode(code);
        c.setNameVi(name);
        c.setStatus(CustomerStatus.ACTIVE);
        Long id = customerRepo.save(c).getId();
        log.info("OQC: auto-provisioned customer {} (code={}, id={})", name, code, id);
        return id;
    }

    /** Normalise a customer display name into a stable uppercase code (≤50 chars): strip diacritics,
     *  collapse runs of non-alphanumeric to a single underscore, trim edge underscores. Mirrors the
     *  IQC supplier code rule so "Brother Industries" → "BROTHER_INDUSTRIES". */
    private static String customerCode(String name) {
        String deDup = name.replace('Đ', 'D').replace('đ', 'd');   // NFD won't decompose Đ/đ — map first
        String stripped = Normalizer.normalize(deDup, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        String code = stripped.toUpperCase().replaceAll("[^A-Z0-9]+", "_").replaceAll("^_+|_+$", "");
        if (code.isEmpty()) code = "KH";
        return code.length() > 50 ? code.substring(0, 50) : code;
    }

    private static String verdictSymbol(Judgment v) {
        return switch (v) { case NG -> "×"; case WARN -> "△"; default -> "○"; };
    }

    private static String nz(String s) { return s == null ? "" : s; }

    private static String sha256(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(64);
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) { throw new IllegalStateException("SHA-256 unavailable", e); }
    }
}
