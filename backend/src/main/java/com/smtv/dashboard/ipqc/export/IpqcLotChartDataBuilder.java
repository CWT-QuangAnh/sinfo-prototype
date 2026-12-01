package com.smtv.dashboard.ipqc.export;

import com.smtv.dashboard.common.export.CpkPoint;
import com.smtv.dashboard.common.export.DimensionChartData;
import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.ipqc.api.dto.IpqcItemDto;
import com.smtv.dashboard.iqc.stats.SpcStats;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/** Pure mapper: IPQC lot items → chart-ready data for the dim items that carry a spec bound and at
 *  least one reading — the rows the web phiếu flags with ↗ and opens an SPC panel for. Mirrors
 *  {@code OqcLotChartDataBuilder}, with one deliberate difference: IPQC verdicts are TRANSCRIBED from
 *  the workbook's phán định grid, so this never re-grades. Per-reading markers use the web's binary
 *  out-of-spec rule and the joining line is tinted from the item's own verdict. No Spring, no DB. */
public final class IpqcLotChartDataBuilder {

    private IpqcLotChartDataBuilder() {}

    /** @param cpkByItemId per-lot Cpk history keyed by {@link IpqcItemDto#id()} (see
     *                    {@link IpqcLotCpkHistoryService}); an item absent from the map charts no Cpk. */
    public static List<DimensionChartData> build(List<IpqcItemDto> items,
                                                 Map<Long, List<CpkPoint>> cpkByItemId) {
        List<DimensionChartData> out = new ArrayList<>();
        for (IpqcItemDto it : items) {
            if (!"dim".equals(it.type())) continue;
            if (it.lsl() == null && it.usl() == null) continue;   // no bound → nothing to chart against
            List<Double> values = it.readings().stream()
                .filter(Objects::nonNull).map(BigDecimal::doubleValue).toList();
            if (values.isEmpty()) continue;

            List<Judgment> verdicts = values.stream()
                .map(v -> outOfSpec(v, it.lsl(), it.usl()) ? Judgment.NG : Judgment.OK).toList();

            out.add(new DimensionChartData(
                null,                      // no KT code in IPQC — the chart title uses the item name
                it.name(),
                it.stdText(),
                it.unit(),
                it.lsl() == null ? null : it.lsl().doubleValue(),
                it.usl() == null ? null : it.usl().doubleValue(),
                it.nominal() == null ? null : it.nominal().doubleValue(),
                values,
                verdicts,
                lineVerdicts(it.verdict(), values.size()),
                SpcStats.histogram(values, 0),
                cpkByItemId.getOrDefault(it.id(), List.of()),
                false));
        }
        return out;
    }

    /** IPQC has no cavity dimension, so a flagged item tints its whole run — from the workbook's own
     *  phán định (△ → WARN, ✕ → NG), never a recomputed window. A run of one has no joining line to
     *  tint, so it keeps only its marker. Parallel to {@code values}. */
    private static List<Judgment> lineVerdicts(String itemVerdict, int size) {
        Judgment[] out = new Judgment[size];
        Judgment agg = "NG".equals(itemVerdict) ? Judgment.NG
                     : "WARN".equals(itemVerdict) ? Judgment.WARN : null;
        if (agg != null && size >= 2) Arrays.fill(out, agg);
        return Arrays.asList(out);
    }

    private static boolean outOfSpec(double v, BigDecimal lsl, BigDecimal usl) {
        return (lsl != null && v < lsl.doubleValue()) || (usl != null && v > usl.doubleValue());
    }
}
