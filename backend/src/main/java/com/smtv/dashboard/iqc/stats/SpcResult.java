package com.smtv.dashboard.iqc.stats;

import java.util.List;

public record SpcResult(
    int n,
    double mean,
    double stdDev,   // population standard deviation
    double min,
    double max,
    Double cp,
    Double cpk,
    List<HistogramBin> histogram
) {}
