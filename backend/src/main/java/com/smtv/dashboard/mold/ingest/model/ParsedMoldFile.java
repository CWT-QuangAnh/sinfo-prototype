package com.smtv.dashboard.mold.ingest.model;

import java.util.List;

/** Parsed 'UPDATE MOLD' sheet. warnings = best-effort parse degradations (missing header anchor,
 *  pair-classifier mismatches, undecodable rand-CAV) → PARTIAL run, never a silent undercount. */
public record ParsedMoldFile(List<ParsedMoldRow> rows, List<String> warnings) {}
