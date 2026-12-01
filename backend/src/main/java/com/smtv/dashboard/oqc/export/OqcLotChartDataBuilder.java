package com.smtv.dashboard.oqc.export;

import com.smtv.dashboard.common.export.CpkPoint;
import com.smtv.dashboard.common.export.DimensionChartData;
import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.iqc.stats.SpcStats;
import com.smtv.dashboard.iqc.stats.SpecVerdictEvaluator;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.oqc.api.dto.OqcInspectionItemDto;
import com.smtv.dashboard.oqc.api.dto.OqcSampleDto;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** Pure mapper: OQC lot inspection items → chart-ready data for the numeric (DIM) items that
 *  resolve to a drawing dimension — the same rows the web phiếu flags with ↗. Mirrors
 *  {@code IqcLotChartDataBuilder}; OQC has a single cavity (cavityNo 0) so line-tinting groups the
 *  whole value run. No Spring, no DB. */
public final class OqcLotChartDataBuilder {

    private OqcLotChartDataBuilder() {}

    /** @param cpkByDimId per-lot Cpk history keyed by {@code drawingDimId} (see
     *                    {@link OqcLotExportService}); an item absent from the map charts no Cpk. */
    public static List<DimensionChartData> build(List<OqcInspectionItemDto> items,
                                                 Map<Long, DrawingDimension> dimById,
                                                 Map<Long, List<CpkPoint>> cpkByDimId) {
        List<DimensionChartData> out = new ArrayList<>();
        for (OqcInspectionItemDto it : items) {
            if (!"DIM".equals(it.itemType()) || it.drawingDimId() == null) continue;
            DrawingDimension dim = dimById.get(it.drawingDimId());
            if (dim == null) continue;
            List<OqcSampleDto> numeric = it.samples().stream().filter(s -> s.value() != null).toList();
            if (numeric.isEmpty()) continue;

            BigDecimal min = dim.getToleranceMin();
            BigDecimal max = dim.getToleranceMax();
            List<Double> values = numeric.stream().map(s -> s.value().doubleValue()).toList();
            List<Judgment> verdicts = numeric.stream()
                .map(s -> SpecVerdictEvaluator.evaluate(s.value(), min, max)).toList();

            out.add(new DimensionChartData(
                null,                        // no KT code for OQC — the chart title uses the item name
                it.itemName(),
                it.specRaw(),
                dim.getUnit(),
                min == null ? null : min.doubleValue(),
                max == null ? null : max.doubleValue(),
                dim.getNominal() == null ? null : dim.getNominal().doubleValue(),
                values,
                verdicts,
                lineVerdicts(verdicts),
                SpcStats.histogram(values, 0),
                cpkByDimId.getOrDefault(it.drawingDimId(), List.of()),
                false));
        }
        return out;
    }

    /** OQC = one cavity, so tint the whole run: any NG → red line, else any WARN → orange. A run of
     *  one has no joining line to tint, so it keeps only its marker. Parallel to {@code values}. */
    private static List<Judgment> lineVerdicts(List<Judgment> verdicts) {
        Judgment[] out = new Judgment[verdicts.size()];
        boolean ng = verdicts.stream().anyMatch(v -> v == Judgment.NG);
        boolean warn = verdicts.stream().anyMatch(v -> v == Judgment.WARN);
        Judgment agg = ng ? Judgment.NG : warn ? Judgment.WARN : null;
        if (agg != null && verdicts.size() >= 2) Arrays.fill(out, agg);
        return Arrays.asList(out);
    }
}
