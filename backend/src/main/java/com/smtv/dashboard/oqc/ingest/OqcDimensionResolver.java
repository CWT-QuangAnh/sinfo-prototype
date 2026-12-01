package com.smtv.dashboard.oqc.ingest;

import com.smtv.dashboard.master.dimension.entity.DimensionStatus;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/** Resolves a (component, item-name) to its drawing_dimensions id. */
@Component
public class OqcDimensionResolver {

    private static final Logger log = LoggerFactory.getLogger(OqcDimensionResolver.class);

    /** Provenance stamped on rows this resolver creates. drawing_dimensions is master data shared with
     *  IQC, and an UNGROUPED OQC item deliberately resolves to an IQC-provisioned row for a shared
     *  component (see {@link OqcDimensionKey}) — so this marker is what makes a row safe to re-code. */
    static final String OQC_PROVENANCE = "auto từ file đo OQC";

    private final DrawingDimensionRepository repo;

    public OqcDimensionResolver(DrawingDimensionRepository repo) { this.repo = repo; }

    public Optional<Long> resolve(Long componentId, String dimensionCode) {
        if (componentId == null || dimensionCode == null) return Optional.empty();
        return repo.findFirstByComponentIdAndDimensionCodeAndStatusOrderByEffectiveFromDesc(
                componentId, dimensionCode, DimensionStatus.ACTIVE)
            .map(d -> d.getId());
    }

    /**
     * Resolve the dimension for one inspection-item row, or auto-provision it from the item's combined
     * spec string when the master has none — mirroring IQC's dimension auto-provision. Without this,
     * OQC files (whose products the IQC flow never sees) carry no drawing_dimensions, so every OQC lot
     * item resolves {@code null} and the wall "danh sách đo" cards — which need a numeric band (nominal
     * + [min,max]) — never render.
     *
     * <p>The row is matched to its master row by (group, name, NOMINAL), not by the stored code string.
     * One group can repeat an item name at two nominals ("Khớp nối · Đường kính ngoài" is both Φ34.4±0.2
     * and Φ19±0.1 on D20A13097012A) — see {@link OqcDimensionKey#withNominal}. Matching on the nominal
     * keeps the identity a property of the ROW ALONE, so a later file that reorders the two rows, or
     * that measures only one of them, still lands on the same master row instead of forking a third.
     *
     * <p>Only creates a numeric ({@code AUTO}) dimension when {@link OqcSpecParser} can extract a nominal
     * AND a tolerance window; a qualitative/CHECK spec falls back to a plain code lookup and never
     * creates (no dimension, item stays master-less).
     */
    public Optional<Long> resolveOrCreate(Long componentId, String groupName, String itemName,
                                          String specRaw, LocalDate effectiveFrom) {
        String base = OqcDimensionKey.of(groupName, itemName);
        if (componentId == null || base == null) return Optional.empty();

        Optional<OqcSpecParser.Spec> spec = OqcSpecParser.parse(specRaw);
        if (spec.isEmpty()) return resolve(componentId, base); // qualitative — no nominal to match on

        // Guard the ck_drawing_tolerance_order CHECK (tolerance_min <= tolerance_max): an inverted or
        // half-open window would crash the whole file's ingest, so skip it — the item stays master-less
        // (no SPC card) rather than failing the file. A nominal OUTSIDE the band is deliberately NOT
        // rejected: a same-sign deviation pair ("8.568-0.03/-0.15") is standard shaft/gear practice and
        // puts the drawing's basic size above the upper limit. Nominal is a label, not a computation
        // input (SpcStats takes only lsl/usl), so it is stored verbatim — see V72.
        OqcSpecParser.Spec sp = spec.get();
        if (sp.min() == null || sp.max() == null || sp.min().compareTo(sp.max()) > 0) {
            log.warn("OQC: spec '{}' for {} has no ordered [min, max] window — skipping dimension auto-provision",
                specRaw, base);
            return Optional.empty();
        }

        List<DrawingDimension> siblings = siblings(componentId, base);
        Optional<DrawingDimension> match = siblings.stream()
            .filter(d -> d.getNominal() != null && d.getNominal().compareTo(sp.nominal()) == 0)
            .findFirst();
        if (match.isPresent()) return Optional.of(match.get().getId());

        // A different nominal under the same (group, name) is a SECOND physical feature. Qualify the
        // new row by its nominal, and retro-qualify a plain-coded sibling so the SPC selector labels
        // both siblings the same way instead of leaving the older one reading as "the default one".
        String code = base;
        if (!siblings.isEmpty()) {
            code = OqcDimensionKey.withNominal(groupName, itemName, sp.nominal());
            retroQualify(siblings, groupName, itemName, base, code);
        }

        DrawingDimension dd = new DrawingDimension();
        dd.setComponentId(componentId);
        dd.setDimensionCode(code);
        dd.setNominalRaw(specRaw);
        dd.setDimensionType("AUTO");
        dd.setNominal(sp.nominal());
        dd.setToleranceMin(sp.min());
        dd.setToleranceMax(sp.max());
        dd.setEffectiveFrom(effectiveFrom != null ? effectiveFrom : LocalDate.now());
        dd.setStatus(DimensionStatus.ACTIVE);
        dd.setNotes(OQC_PROVENANCE);
        return Optional.of(repo.save(dd).getId());
    }

    /** Every ACTIVE master row of this component sharing the (group, name) base code, whatever nominal
     *  qualifier it carries — including rows stored before the qualifier existed. Filtered in memory
     *  rather than with a {@code LIKE 'base@%'} query because an item name may itself contain a LIKE
     *  wildcard; a component holds only a few dozen dimensions. */
    private List<DrawingDimension> siblings(Long componentId, String base) {
        return repo.findByComponent(componentId, null).stream()
            .filter(d -> d.getStatus() == DimensionStatus.ACTIVE)
            .filter(d -> base.equals(OqcDimensionKey.base(d.getDimensionCode())))
            .toList();
    }

    /** Re-code a plain (unqualified) sibling to carry its own nominal, so two same-named features in one
     *  group are labelled symmetrically. No-op when the sibling has no nominal to qualify with, when the
     *  target code is already taken (which would violate uk_drawing_dimensions), or when the row is not
     *  one this resolver provisioned — re-coding a row IQC owns would silently detach every IQC
     *  measurement that resolves through {@code IqcUpserter}'s index-by-code. */
    private void retroQualify(List<DrawingDimension> siblings, String groupName, String itemName,
                              String base, String newSiblingCode) {
        DrawingDimension plain = siblings.stream()
            .filter(d -> base.equals(d.getDimensionCode()))
            .findFirst().orElse(null);
        if (plain == null || plain.getNominal() == null) return;
        if (!OQC_PROVENANCE.equals(plain.getNotes())) {
            log.info("OQC: '{}' repeats at another nominal, but the existing master row is not OQC-owned "
                + "— leaving its code untouched", base);
            return;
        }
        String qualified = OqcDimensionKey.withNominal(groupName, itemName, plain.getNominal());
        if (qualified.equals(newSiblingCode)) return;
        boolean taken = siblings.stream().anyMatch(d -> qualified.equals(d.getDimensionCode()));
        if (taken) return;
        log.info("OQC: '{}' repeats at another nominal — re-coding the existing master row to '{}'",
            base, qualified);
        plain.setDimensionCode(qualified);
        repo.save(plain);
    }
}
