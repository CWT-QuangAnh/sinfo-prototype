package com.smtv.dashboard.iqc.ingest.excel;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.List;
import java.util.Optional;

/** Parses an IQC sheet date string (H7) tolerantly. Real workbooks use either {@code d.M.yyyy}
 *  ("9.5.2026") or {@code yyyy.M.d} ("2026.05.27"), with {@code .} or {@code /} separators.
 *  Returns empty for blank or genuinely unparseable input (so the caller can fall back to the
 *  path-derived date rather than hard-failing). STRICT resolving rejects impossible dates. */
public final class IqcDateParser {
    private IqcDateParser() {}

    private static final List<DateTimeFormatter> FORMATS = List.of(
        fmt("d.M.uuuu"), fmt("uuuu.M.d"), fmt("d/M/uuuu"), fmt("uuuu/M/d"));

    private static DateTimeFormatter fmt(String pattern) {
        return DateTimeFormatter.ofPattern(pattern).withResolverStyle(ResolverStyle.STRICT);
    }

    public static Optional<LocalDate> parse(String raw) {
        if (raw == null) return Optional.empty();
        String s = raw.trim();
        if (s.isEmpty()) return Optional.empty();
        for (DateTimeFormatter f : FORMATS) {
            try {
                return Optional.of(LocalDate.parse(s, f));
            } catch (Exception ignore) { /* try next format */ }
        }
        return Optional.empty();
    }
}
