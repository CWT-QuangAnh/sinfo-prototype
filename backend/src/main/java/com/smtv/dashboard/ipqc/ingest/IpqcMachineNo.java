package com.smtv.dashboard.ipqc.ingest;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Reads the "Số máy" that identifies which physical machine produced a phiếu (051, 062, 090, 229…).
 *
 * <p>It is part of {@code uk_ipqc_lots}: the factory runs one mã on two or three machines within the
 * same shift, one phiếu each, and without máy số those phiếu share a natural key and overwrite one
 * another. Because it is a key component the value must be DETERMINISTIC — a reading that varies
 * between polls would insert a duplicate rather than update the existing lot — and never null, since
 * Postgres treats each NULL in a unique index as distinct and would stop deduplicating altogether.
 *
 * <p>The workbook header is the ONLY source. The file name is deliberately not consulted: its trailing
 * number is just as often a spec ("(50TC 230)", "(35T-025)", "DMA6452-007") as a machine, so trusting
 * it would invent machines that do not exist. A header that is missing, mistyped ("Máy số : .13h…") or
 * copied over from another machine's workbook therefore yields {@link #UNKNOWN}, and the phiếu is
 * fixed at the source rather than guessed at here.
 *
 * <p>Machine numbers are exactly three digits — that is what makes them findable inside the dot-leader
 * run the header writes them in ("Máy số : …062............."). A run of any other length is rejected
 * rather than trimmed to fit. */
public final class IpqcMachineNo {

    private IpqcMachineNo() {}

    /** The unknown sentinel: "" rather than null, so the unique key keeps deduplicating. */
    public static final String UNKNOWN = "";

    /** A standalone 3-digit run — not part of a longer number like "0952". */
    private static final Pattern TOKEN = Pattern.compile("(?<![0-9])([0-9]{3})(?![0-9])");

    /** The number in a "Máy số" header cell, or empty when the cell is missing or malformed. */
    public static Optional<String> fromLabel(String rawLabelValue) {
        if (rawLabelValue == null) return Optional.empty();
        Matcher m = TOKEN.matcher(rawLabelValue);
        return m.find() ? Optional.of(m.group(1)) : Optional.empty();
    }

    /** The header value if it parses, else {@link #UNKNOWN}. Never null. */
    public static String resolve(String rawLabelValue) {
        return fromLabel(rawLabelValue).orElse(UNKNOWN);
    }
}
