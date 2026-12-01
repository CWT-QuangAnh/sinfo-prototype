package com.smtv.dashboard.iqc.initialeval.ingest.model;

import java.math.BigDecimal;
import java.util.List;

/** One cavity row: label (#45A), extracted cavity number (45), 5 samples, verdict symbol (○/△/×). */
public record ParsedEvalCavity(
        String cavityLabel,
        Integer cavityNo,
        List<BigDecimal> samples,
        String verdictSymbol
) {}
