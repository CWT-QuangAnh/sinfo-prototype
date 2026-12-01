package com.smtv.dashboard.iqc.stats;

import java.util.ArrayList;
import java.util.List;

/** Pure SPC summary stats over a set of measured values for one dimension. No Spring, no DB. */
public final class SpcStats {

    private SpcStats() {}

    /** Capability for a spec that may be one-sided. Both limits present → identical to {@link #compute};
     *  one limit null → one-sided Cpk (Cpl or Cpu) with the histogram framed on the data range; both null
     *  → an empty result. Lets JAM pull-force items ("Trên 19.6 N", lower bound only) render an SPC panel. */
    public static SpcResult computeWithLimits(List<Double> values, Double lsl, Double usl, int bins) {
        if (lsl != null && usl != null) return compute(values, lsl, usl, bins);
        if (lsl == null && usl == null) return new SpcResult(0, 0, 0, 0, 0, null, null, List.of());
        int n = values.size();
        if (n == 0) return new SpcResult(0, 0, 0, 0, 0, null, null, List.of());

        double sum = 0, min = Double.MAX_VALUE, max = -Double.MAX_VALUE;
        for (double v : values) {
            sum += v;
            if (v < min) min = v;
            if (v > max) max = v;
        }
        double mean = sum / n;
        double sq = 0;
        for (double v : values) sq += (v - mean) * (v - mean);
        double sd = Math.sqrt(sq / n);

        boolean lower = usl == null;                 // lower bound only (Trên X)
        double limit = lower ? lsl : usl;
        double dist = lower ? (mean - limit) : (limit - mean);
        // one-sided Cpk (Cpl/Cpu); Cp is undefined one-sided, so report it equal to Cpk for the UI.
        boolean degenerate = (max == min);
        Double cpk = degenerate ? null : dist / (3 * sd);
        return new SpcResult(n, mean, sd, min, max, cpk, cpk, histogram(values, bins));
    }

    public static SpcResult compute(List<Double> values, double lsl, double usl, int bins) {
        int n = values.size();
        if (n == 0) {
            return new SpcResult(0, 0, 0, 0, 0, null, null, List.of());
        }
        double sum = 0, min = Double.MAX_VALUE, max = -Double.MAX_VALUE;
        for (double v : values) {
            sum += v;
            if (v < min) min = v;
            if (v > max) max = v;
        }
        double mean = sum / n;
        double sq = 0;
        for (double v : values) sq += (v - mean) * (v - mean);
        double sd = Math.sqrt(sq / n); // population sd

        // Zero variation makes Cp/Cpk mathematically undefined (+∞). A constant series (max == min, float-robust
        // — escapes an exact `sd == 0` check when float noise leaves σ≈1e-14) reports N/A (null), rendered "—",
        // instead of dividing by ~0 and fabricating an absurd index. Real capability needs real variation.
        boolean degenerate = (max == min);
        Double cp = degenerate ? null : (usl - lsl) / (6 * sd);
        Double cpk = degenerate ? null : Math.min((usl - mean), (mean - lsl)) / (3 * sd);

        return new SpcResult(n, mean, sd, min, max, cp, cpk, histogram(values, bins));
    }

    /** Data-range histogram: bins span [min(values), max(values)] with a sample-size-driven count, so the
     *  distribution shape is always resolved regardless of how wide the spec is. Spec limits are drawn as
     *  overlay lines by the frontend, not used here. {@code bins > 0} overrides the auto √n count. */
    public static List<HistogramBin> histogram(List<Double> values, int bins) {
        int n = values.size();
        if (n == 0) return List.of();
        double min = Double.MAX_VALUE, max = -Double.MAX_VALUE;
        for (double v : values) {
            if (v < min) min = v;
            if (v > max) max = v;
        }
        // All values equal → one bin around the value (avoid zero width / divide-by-zero).
        if (max <= min) {
            double eps = min == 0 ? 0.5 : Math.abs(min) * 0.001;
            return List.of(new HistogramBin(min - eps, max + eps, n));
        }
        int k = bins > 0 ? bins : Math.min(20, Math.max(5, (int) Math.round(Math.sqrt(n))));
        double width = (max - min) / k;
        int[] counts = new int[k];
        for (double v : values) {
            int idx = (int) Math.floor((v - min) / width);
            if (idx < 0) idx = 0;
            if (idx >= k) idx = k - 1;
            counts[idx]++;
        }
        List<HistogramBin> out = new ArrayList<>(k);
        for (int i = 0; i < k; i++) {
            out.add(new HistogramBin(min + i * width, min + (i + 1) * width, counts[i]));
        }
        return out;
    }
}
