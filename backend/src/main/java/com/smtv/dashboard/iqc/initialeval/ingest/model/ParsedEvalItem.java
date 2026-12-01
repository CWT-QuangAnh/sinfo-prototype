package com.smtv.dashboard.iqc.initialeval.ingest.model;

import java.util.List;

/**
 * One "No" group from the FORM sheet.
 * {@code specNominal} and {@code toleranceRaw} are carry-forwarded from the first (merged) row of the group.
 */
public record ParsedEvalItem(
        int no,
        String specNominal,
        String toleranceRaw,
        String tool,
        String specUpper,
        String specLower,
        String limitUpper,
        String limitLower,
        List<ParsedEvalCavity> cavities
) {}
