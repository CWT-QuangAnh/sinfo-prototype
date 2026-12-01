package com.smtv.dashboard.claim.ingest.model;

import java.util.List;

/** Parse result for the claim workbook. {@code warnings} carries human-readable parse diagnostics
 *  (missing header anchors, dropped unknown-HẠNG-MỤC rows, unparseable rates/dates) so the ingestion
 *  service can surface PARTIAL runs instead of silently-successful undercounts; empty for a clean file. */
public record ParsedClaimFile(
    List<ParsedClaimRow> rows,
    List<String> warnings) {}
