package com.smtv.dashboard.ph.ingest;

import java.time.Instant;
import java.util.List;

public final class PhParseResult {
    /** One workbook reading row: a timestamp plus both systems' values (either may be null). */
    public record ParsedPhRow(Instant readAt, Double phStpValue, Double phWwtpValue) {}
    public record ParsedPhFile(List<ParsedPhRow> rows, List<String> warnings) {}
    private PhParseResult() {}
}
