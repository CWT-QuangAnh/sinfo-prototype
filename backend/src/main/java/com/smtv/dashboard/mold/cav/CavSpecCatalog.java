package com.smtv.dashboard.mold.cav;

import com.smtv.dashboard.mold.entity.MoldLifespan;
import com.smtv.dashboard.mold.repository.MoldRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.SortedSet;

/** The mold-defined cavity set per (drawing_code, supplier). When a part+NCC has multiple mold
 *  generations, the NEWEST generation wins (highest cavity numbers) — the older generation is retired
 *  from production and IQC only measures the current one, so unioning would fabricate missing cavities.
 *  Molds with no parseable rand_cav_text (R5) or no supplier link are excluded. */
@Component
public class CavSpecCatalog {

    private final MoldRepository moldRepo;

    public CavSpecCatalog(MoldRepository moldRepo) { this.moldRepo = moldRepo; }

    /** (drawing_code, supplier_id) → the newest generation's cavity spec. */
    @Transactional(readOnly = true)
    public Map<CodeSupplier, DrawingSpec> definedByCodeSupplier() {
        Map<CodeSupplier, MoldLifespan> chosenRow = new LinkedHashMap<>();
        Map<CodeSupplier, SortedSet<Integer>> chosenIds = new HashMap<>();
        for (MoldLifespan m : moldRepo.findAll()) {
            if (m.getSupplierId() == null) continue;                 // no supplier link → can't match a lot
            SortedSet<Integer> ids = CavSpecParser.parse(m.getRandCavText());
            if (ids.isEmpty()) continue;                             // R5: not engraved / unparseable
            CodeSupplier key = new CodeSupplier(m.getDrawingCode(), m.getSupplierId());
            SortedSet<Integer> best = chosenIds.get(key);
            if (best == null || isNewerGeneration(ids, best)) {
                chosenRow.put(key, m);
                chosenIds.put(key, ids);
            }
        }
        Map<CodeSupplier, DrawingSpec> out = new LinkedHashMap<>();
        chosenRow.forEach((k, m) -> out.put(k, new DrawingSpec(chosenIds.get(k), m.getPartName(), m.getSupplierName())));
        return out;
    }

    /** Newest generation = higher max cavity id; tie-break higher min id, then larger count. */
    private static boolean isNewerGeneration(SortedSet<Integer> cand, SortedSet<Integer> best) {
        if (!cand.last().equals(best.last())) return cand.last() > best.last();
        if (!cand.first().equals(best.first())) return cand.first() > best.first();
        return cand.size() > best.size();
    }

    /** "#min - #max", or "#n" for a single id; "" for empty. */
    public static String cavRange(SortedSet<Integer> ids) {
        if (ids.isEmpty()) return "";
        int min = ids.first(), max = ids.last();
        return min == max ? "#" + min : "#" + min + " - #" + max;
    }

    public record CodeSupplier(String drawingCode, Long supplierId) {}

    public record DrawingSpec(SortedSet<Integer> ids, String partName, String supplierName) {}
}
