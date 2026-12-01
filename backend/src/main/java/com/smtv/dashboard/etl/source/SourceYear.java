package com.smtv.dashboard.etl.source;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads the year a polled workbook belongs to out of its {@code Năm <yyyy>} folder segment — the same
 * segment the polling {@code dirInclude} already pins, so every production file has one.
 * <p>
 * Used to qualify STT-based natural keys: STT restarts at 1 in each year's workbook, so an un-yeared
 * key would make two years' row 1 the same DB row and the files would overwrite each other on every
 * poll. Ingests outside that tree (dev fixtures, tests) get the {@link #UNKNOWN} sentinel rather than
 * a second key scheme.
 */
public final class SourceYear {

    /** Key segment for a file that sits outside any {@code Năm <yyyy>} folder. */
    public static final String UNKNOWN = "0000";

    /** Whole-segment match so "Báo cáo Năm 2026 tổng hợp" is NOT read as a year folder. */
    private static final Pattern NAM_FOLDER = Pattern.compile("^năm\\s*(\\d{4})$");

    private SourceYear() {}

    /** The deepest {@code Năm <yyyy>} segment of {@code sourceFilePath}, or {@link #UNKNOWN}. */
    public static String of(String sourceFilePath) {
        if (sourceFilePath == null) return UNKNOWN;
        String[] segments = sourceFilePath.split("[/\\\\]");
        for (int i = segments.length - 1; i >= 0; i--) {
            Matcher m = NAM_FOLDER.matcher(segments[i].trim().toLowerCase(Locale.ROOT));
            if (m.matches()) return m.group(1);
        }
        return UNKNOWN;
    }
}
