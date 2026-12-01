package com.smtv.dashboard.ipqc.export;

import com.smtv.dashboard.common.export.CpkPoint;
import com.smtv.dashboard.ipqc.api.dto.IpqcItemDto;
import com.smtv.dashboard.ipqc.api.dto.IpqcLotDetailDto;
import com.smtv.dashboard.ipqc.entity.IpqcLot;
import com.smtv.dashboard.ipqc.repository.IpqcLotRepository;
import com.smtv.dashboard.ipqc.repository.IpqcSpcRepository;
import com.smtv.dashboard.ipqc.repository.IpqcSpcRepository.HistoryRow;
import com.smtv.dashboard.iqc.stats.SpcStats;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Per-lot Cpk history for every charted item of ONE exported IPQC lot, in two queries (lots, then
 * their readings) regardless of how many items the phiếu carries. Mirrors
 * {@code OqcLotCpkHistoryService}, with one deliberate difference: IPQC charts ONE-SIDED capability
 * too, because its own SPC panel ({@code IpqcSpcService}) does — the export must agree with the
 * screen it came from.
 *
 * <p>Scope is "from the exported lot backwards": lots of the same (machine, sku) inspected on or
 * before its inspection date, the most recent {@link #MAX_LOTS}, ordered oldest → newest so the chart
 * reads left to right. An IPQC lot key is (machine, sku, date, shift, seq), so same-day sibling lots
 * are all included — the cut-off is by date, as in the IQC/OQC history services.
 */
@Service
public class IpqcLotCpkHistoryService {

    /** Lots charted per item — the exported lot and the 19 before it. */
    private static final int MAX_LOTS = 20;
    /** Per-lot points read only cpk → bins irrelevant; pass the minimum legal value. */
    private static final int UNUSED_BINS = 1;

    private final IpqcLotRepository lotRepo;
    private final IpqcSpcRepository spcRepo;

    public IpqcLotCpkHistoryService(IpqcLotRepository lotRepo, IpqcSpcRepository spcRepo) {
        this.lotRepo = lotRepo;
        this.spcRepo = spcRepo;
    }

    /** @return per {@link IpqcItemDto#id()} of the exported lot, its lots' Cpk oldest → newest; items
     *          with no spec bound are absent — there is no capability to chart. */
    @Transactional(readOnly = true)
    public Map<Long, List<CpkPoint>> forLot(IpqcLotDetailDto lot) {
        if (lot.inspectionDate() == null) return Map.of();
        List<IpqcItemDto> charted = lot.items().stream()
            .filter(it -> "dim".equals(it.type()))
            .filter(it -> it.lsl() != null || it.usl() != null)
            .toList();
        if (charted.isEmpty()) return Map.of();

        List<IpqcLot> lots = new ArrayList<>(lotRepo.search(
            // Scoped to the lot's model too: one PIN pin-drawing feeds several models, and their lots
            // would otherwise crowd this one's out of the MAX_LOTS window.
            lot.machine(), lot.sku(), lot.model(), null, lot.inspectionDate(), null,
            PageRequest.of(0, MAX_LOTS)).getContent());
        if (lots.isEmpty()) return Map.of();
        Collections.reverse(lots);   // search() is newest-first; the chart reads oldest → newest

        Map<String, Map<Long, List<Double>>> readings = readingsByIdentityAndLot(lots);

        Map<Long, List<CpkPoint>> out = new LinkedHashMap<>();
        for (IpqcItemDto it : charted) {
            Map<Long, List<Double>> byLot = readings.getOrDefault(
                identity(lot.model(), it.name(), it.nominal(), it.lsl(), it.usl()), Map.of());
            if (byLot.isEmpty()) continue;
            Double lsl = it.lsl() == null ? null : it.lsl().doubleValue();
            Double usl = it.usl() == null ? null : it.usl().doubleValue();
            List<CpkPoint> points = new ArrayList<>();
            for (IpqcLot l : lots) {
                List<Double> values = byLot.get(l.getId());
                if (values == null || values.isEmpty()) continue;   // lot never measured this item
                Double cpk = SpcStats.computeWithLimits(values, lsl, usl, UNUSED_BINS).cpk();
                // A lot whose readings never vary has no Cpk at all (σ = 0). It is left OUT rather
                // than charted as a hole: on coarse dimensions those lots are common, and the
                // resulting broken line reads as missing data instead of "no figure exists".
                if (cpk == null) continue;
                points.add(CpkPoint.of(l.getInspectionDate(), cpk));
            }
            out.put(it.id(), points);
        }
        return out;
    }

    private Map<String, Map<Long, List<Double>>> readingsByIdentityAndLot(List<IpqcLot> lots) {
        List<Long> lotIds = lots.stream().map(IpqcLot::getId).toList();
        Map<String, Map<Long, List<Double>>> out = new HashMap<>();
        for (HistoryRow r : spcRepo.findHistory(lotIds)) {
            if (r.getValue() == null) continue;
            out.computeIfAbsent(
                    identity(r.getModel(), r.getName(), r.getNominal(), r.getLsl(), r.getUsl()),
                    k -> new HashMap<>())
               .computeIfAbsent(r.getLotId(), k -> new ArrayList<>())
               .add(r.getValue().doubleValue());
        }
        return out;
    }

    /** IPQC's dimension identity — the same key {@code IpqcSpcRepository.findPooled} matches on,
     *  rendered as a string so null components compare equal (the SQL uses IS NOT DISTINCT FROM) and
     *  scale-normalised so numeric(10,3) 0.520 and a 0.52 literal are one dimension, not two. */
    private static String identity(String model, String name,
                                   BigDecimal nominal, BigDecimal lsl, BigDecimal usl) {
        // A separator that cannot occur in a model or item name — joining on "" would let
        // ("AB","C") and ("A","BC") collide into one dimension.
        return String.join("\u0001", String.valueOf(model), String.valueOf(name),
            plain(nominal), plain(lsl), plain(usl));
    }

    private static String plain(BigDecimal v) {
        return v == null ? "-" : v.stripTrailingZeros().toPlainString();
    }
}
