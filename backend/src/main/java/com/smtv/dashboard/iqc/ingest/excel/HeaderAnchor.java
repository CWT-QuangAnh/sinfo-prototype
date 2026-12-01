package com.smtv.dashboard.iqc.ingest.excel;

import org.apache.poi.ss.usermodel.Row;

import java.util.Locale;

/** Locates a column in a header row by a normalized substring match (handles multi-line headers). */
public final class HeaderAnchor {
    private HeaderAnchor() {}

    /** Column index whose header cell contains {@code needle} (case/space/newline-insensitive), or -1. */
    public static int columnContaining(Row header, String needle) {
        if (header == null || needle == null) return -1;
        String n = normalize(needle);
        for (int c = 0; c < header.getLastCellNum(); c++) {
            String v = PoiCells.string(header.getCell(c));
            if (v != null && normalize(v).contains(n)) return c;
        }
        return -1;
    }

    private static String normalize(String s) {
        return s.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
    }
}
