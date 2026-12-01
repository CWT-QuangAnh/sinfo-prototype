package com.smtv.dashboard.oqc.ingest.excel;

import java.text.Normalizer;

/**
 * Normalizes full-width / ideographic characters from the OQC "Data xuất hàng" sheet (D-OQC-5).
 * NFKC folds full-width Latin (Ｔ), full-width digits (０-９), full-width punctuation (．（）),
 * and the ideographic space (U+3000 → ASCII space). Trims and maps blank → null.
 */
public final class OqcText {
    private OqcText() {}

    /** NFKC-normalize, collapse the ideographic space, trim; {@code null} when blank. */
    public static String normalize(String s) {
        if (s == null) return null;
        String n = Normalizer.normalize(s, Normalizer.Form.NFKC).replace('　', ' ').trim();
        return n.isEmpty() ? null : n;
    }

    /**
     * Drop a trailing "Ltd" company suffix (any case, optional trailing period, optional preceding
     * comma of a "Co., Ltd" form) so "Brother Industries Ltd" and "Brother Industries" resolve to the
     * same customer. Only a standalone trailing token is stripped — a name genuinely ending in "…ltd"
     * (e.g. "Alutd") or a mid-string occurrence is left untouched. Passes {@code null} through.
     */
    public static String stripLtdSuffix(String s) {
        if (s == null) return null;
        return s.replaceFirst("(?i)[\\s,]+ltd\\.?\\s*$", "").trim();
    }

    /** Strip a single leading '(' / '（' and trailing ')' / '）' (after NFKC) from a parenthesized code. */
    public static String stripParens(String s) {
        String n = normalize(s);
        if (n == null) return null;
        if (n.startsWith("(")) n = n.substring(1);
        if (n.endsWith(")")) n = n.substring(0, n.length() - 1);
        n = n.trim();
        return n.isEmpty() ? null : n;
    }
}
