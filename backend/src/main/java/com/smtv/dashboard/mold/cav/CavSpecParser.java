package com.smtv.dashboard.mold.cav;

import java.util.SortedSet;
import java.util.TreeSet;

/**
 * Parses a mold engraving-range string (col I "Số Cav" of UPDATE MOLD, persisted as
 * {@code mold_lifespans.rand_cav_text}) into the set of cavity ids it declares.
 *
 * <p>Real formats (from the planning spike): {@code V5~V8}, {@code V9-V12}, {@code V41~56},
 * {@code V1~4}, {@code v1~V4}, {@code V9~v16}, {@code V1,4,5,8}, {@code V1}, {@code không khắc}.
 * The numeric part is the shared cavity id — mold {@code Vn} ≡ IQC {@code #n}; the {@code V}/{@code #}
 * prefix is notation only. A non-engraved mold ({@code "không khắc"}/blank/null) yields an EMPTY set:
 * we never fabricate {@code 1..n} from the count (honest-data, mirrors B-MOLD UNTRACKED).
 */
public final class CavSpecParser {

    private CavSpecParser() {}

    public static SortedSet<Integer> parse(String randCavText) {
        SortedSet<Integer> out = new TreeSet<>();
        if (randCavText == null) return out;
        String s = randCavText.trim().toLowerCase();
        if (s.isEmpty() || s.equals("không khắc")) return out;
        for (String token : s.split(",")) {
            String t = token.trim();
            if (t.isEmpty()) continue;
            String[] parts = t.split("[~\\-]");
            if (parts.length == 2) {
                Integer a = digits(parts[0]);
                Integer b = digits(parts[1]);
                // a > b (inverted range) is treated as a data-quality issue and dropped silently;
                // the caller cannot distinguish it from an empty spec, which is acceptable here.
                if (a != null && b != null && a <= b) {
                    for (int i = a; i <= b; i++) out.add(i);
                }
            } else {
                Integer v = digits(t);
                if (v != null) out.add(v);
            }
        }
        return out;
    }

    /** The integer formed by the digits in {@code t} (strips the {@code v} prefix and any noise), or null. */
    private static Integer digits(String t) {
        String d = t.replaceAll("[^0-9]", "");
        return d.isEmpty() ? null : Integer.valueOf(d);
    }
}
