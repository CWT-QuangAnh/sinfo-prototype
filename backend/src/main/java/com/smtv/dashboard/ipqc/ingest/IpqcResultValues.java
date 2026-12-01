package com.smtv.dashboard.ipqc.ingest;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Classifies a sample cell into numeric readings (or none, for a pass/fail mark) and parses a
 *  standard-text string into a numeric spec window. Pure, null-safe, no POI dependency. */
public final class IpqcResultValues {
    private IpqcResultValues() {}

    private static final Pattern PASS = Pattern.compile("^[oOΟοО✓✔]$");           // o/O + Greek/Cyrillic O + ticks
    private static final Pattern FAIL = Pattern.compile("^(?i:x|×|✗|ng)$");
    private static final Pattern NUMBER = Pattern.compile("-?\\d+(?:[.,]\\d+)?");
    // any trailing letter run — \p{L} so Vietnamese units keep their diacritics ("vòng", not "ng")
    private static final Pattern UNIT = Pattern.compile("(\\p{L}+)\\s*$");
    // a "lo[unit] ~ hi[unit]" tolerance range, e.g. "0.52mm~ 0.57mm" or "243mm~263mm". JAM embeds these
    // in the item name (it has no standard column), sometimes several per merged cell — one per dimension.
    private static final String RANGE_RE =
        "-?\\d+(?:[.,]\\d+)?\\s*\\p{L}*\\s*~\\s*-?\\d+(?:[.,]\\d+)?\\s*\\p{L}*";
    // a one-sided lower bound, e.g. "Trên 19.6 N" / "Trên 8N" (= "above X"). JAM pull-force / pull-out
    // tests carry this in the name instead of a two-sided range.
    private static final String ONE_SIDED_RE = "tr[êe]n\\s*-?\\d+(?:[.,]\\d+)?\\s*\\p{L}*";
    private static final Pattern ONE_SIDED_LOWER = Pattern.compile("(?iu)" + ONE_SIDED_RE);
    // either spec form, scanned in document order
    private static final Pattern SPEC_TOKEN = Pattern.compile(RANGE_RE + "|(?iu:" + ONE_SIDED_RE + ")");
    // nominal ± tolerance, e.g. "2.45 ±0.1", "90độ±2", "90°±2°". Optional °/độ between nominal and ±.
    private static final Pattern PLUS_MINUS = Pattern.compile(
        "(-?\\d+(?:[.,]\\d+)?)\\s*(?:°|độ)?\\s*±\\s*(\\d+(?:[.,]\\d+)?)", Pattern.UNICODE_CASE);
    // asymmetric "nominal +X/-Y", e.g. "5 +0.7/-0.3" → LSL=nominal-Y, USL=nominal+X (WELD weld-size dim 1).
    private static final Pattern PLUS_OVER_MINUS = Pattern.compile(
        "(-?\\d+(?:[.,]\\d+)?)\\s*\\+\\s*(\\d+(?:[.,]\\d+)?)\\s*/\\s*[-–]\\s*(\\d+(?:[.,]\\d+)?)");
    // an explicit dash range "2.5-3" / "2.5 – 3" (en dash too). Requires a dash, so "1.5 và 1.7" won't match.
    private static final Pattern DASH_RANGE = Pattern.compile(
        "(\\d+(?:[.,]\\d+)?)\\s*[-–]\\s*(\\d+(?:[.,]\\d+)?)");
    // one-sided "X[unit] Min" (lower bound) / "X[unit] Max" (upper bound), e.g. "12N Min", "0.2Max".
    private static final Pattern MIN_BOUND = Pattern.compile(
        "(-?\\d+(?:[.,]\\d+)?)\\s*\\p{L}*\\s*min", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern MAX_BOUND = Pattern.compile(
        "(-?\\d+(?:[.,]\\d+)?)\\s*\\p{L}*\\s*max", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    public record SpecWindow(BigDecimal lsl, BigDecimal usl, BigDecimal nominal, String unit) {}

    public static boolean isPassMark(String cell) {
        return cell != null && PASS.matcher(cell.trim()).matches();
    }

    public static boolean isFailMark(String cell) {
        return cell != null && FAIL.matcher(cell.trim()).matches();
    }

    /** Maps a per-dimension "phán định" grid cell to a verdict: ○ (and o/O/ticks) → OK, △ → WARN
     *  (Sát NG), × / X / ✗ / ng → NG, blank or unrecognised → null (trống — not judged). */
    public static String verdictGlyph(String cell) {
        if (cell == null) return null;
        String s = cell.trim();
        if (s.isEmpty()) return null;
        if (s.equals("△") || s.equals("▲")) return "WARN";
        if (isFailMark(s)) return "NG";
        if (s.equals("○") || s.equals("◯") || isPassMark(s)) return "OK";
        return null;
    }

    /** Numeric readings carried by a sample cell. Pass/fail marks → empty. Ratio "a/b" → [a, b].
     *  Range "a~b" → [midpoint]. Plain number → [n]. Anything else → empty. */
    public static List<BigDecimal> readings(String cell) {
        if (cell == null) return List.of();
        String s = cell.trim();
        if (s.isEmpty() || isPassMark(s) || isFailMark(s)) return List.of();
        if (s.contains("~")) {
            List<BigDecimal> nums = numbers(s);
            if (nums.size() >= 2) {
                BigDecimal mid = nums.get(0).add(nums.get(1)).divide(new BigDecimal("2"), 4, RoundingMode.HALF_UP);
                return List.of(mid);
            }
            return nums;
        }
        if (s.contains("/")) {
            return numbers(s);   // pull-force pairs "37/39" → both readings
        }
        return numbers(s);
    }

    /** Parses a standard text into a spec window: a two-sided "a~b" → [a,b], or a one-sided "Trên X"
     *  → LSL=X with USL open (null). A trailing unit token is captured in both cases. */
    public static Optional<SpecWindow> specFromStd(String stdText) {
        if (stdText == null) return Optional.empty();
        String s = Normalizer.normalize(stdText, Normalizer.Form.NFC).trim();

        // 0) asymmetric "nominal +X/-Y"
        Matcher pom = PLUS_OVER_MINUS.matcher(s);
        if (pom.find()) {
            BigDecimal nom = new BigDecimal(pom.group(1).replace(',', '.'));
            BigDecimal up  = new BigDecimal(pom.group(2).replace(',', '.'));
            BigDecimal dn  = new BigDecimal(pom.group(3).replace(',', '.'));
            return Optional.of(new SpecWindow(nom.subtract(dn), nom.add(up), nom, null));
        }

        // 1) nominal ± tolerance
        Matcher pm = PLUS_MINUS.matcher(s);
        if (pm.find()) {
            BigDecimal nom = new BigDecimal(pm.group(1).replace(',', '.'));
            BigDecimal tol = new BigDecimal(pm.group(2).replace(',', '.'));
            return Optional.of(new SpecWindow(nom.subtract(tol), nom.add(tol), nom, null));
        }
        // 2) one-sided "X Min" (lower) / "X Max" (upper)
        Matcher minM = MIN_BOUND.matcher(s);
        if (minM.find()) return Optional.of(new SpecWindow(
            new BigDecimal(minM.group(1).replace(',', '.')), null, null, null));
        Matcher maxM = MAX_BOUND.matcher(s);
        if (maxM.find()) return Optional.of(new SpecWindow(
            null, new BigDecimal(maxM.group(1).replace(',', '.')), null, null));
        // 3) explicit dash range "a-b" (only when there is no "~", handled below)
        if (!s.contains("~")) {
            Matcher dr = DASH_RANGE.matcher(s);
            if (dr.find()) return Optional.of(new SpecWindow(
                new BigDecimal(dr.group(1).replace(',', '.')),
                new BigDecimal(dr.group(2).replace(',', '.')), null, null));
        }

        if (!s.contains("~")) {
            // one-sided lower bound "Trên X [unit]" → LSL only
            if (!ONE_SIDED_LOWER.matcher(s).find()) return Optional.empty();
            List<BigDecimal> nums = numbers(s);
            if (nums.isEmpty()) return Optional.empty();
            Matcher um = UNIT.matcher(s);
            String unit = um.find() ? um.group(1) : null;
            return Optional.of(new SpecWindow(nums.get(0), null, null, unit));
        }
        String[] halves = s.split("~", 2);
        List<BigDecimal> lo = numbers(halves[0]);
        List<BigDecimal> hi = numbers(halves[1]);
        if (lo.isEmpty() || hi.isEmpty()) return Optional.empty();
        BigDecimal lsl = lo.get(lo.size() - 1);
        BigDecimal usl = hi.get(0);
        Matcher um = UNIT.matcher(halves[1].trim());
        String unit = um.find() ? um.group(1) : null;
        return Optional.of(new SpecWindow(lsl, usl, null, unit));
    }

    /** Every embedded spec token in a free-text name, in document order: a two-sided "a~b" tolerance
     *  range or a one-sided "Trên X" lower bound. JAM has no standard column, so a merged item-name cell
     *  carries one token per measured dimension (one per data row); each is the candidate spec for a row. */
    public static List<String> specTokensInText(String text) {
        if (text == null) return List.of();
        String s = Normalizer.normalize(text, Normalizer.Form.NFC);
        List<String> out = new ArrayList<>();
        Matcher m = SPEC_TOKEN.matcher(s);
        while (m.find()) out.add(m.group().replaceAll("[\\s　]+", " ").trim());  // collapse runs of spaces
        return out;
    }

    /** The display label left after removing every embedded spec token and any parens it emptied. A
     *  connector sub-label that distinguishes one merged-block row from another (e.g. "Tanshicover:")
     *  is preserved — only the numeric range/bound is removed. */
    public static String stripSpecTokens(String text) {
        if (text == null) return null;
        String s = Normalizer.normalize(text, Normalizer.Form.NFC);
        s = SPEC_TOKEN.matcher(s).replaceAll(" ");
        s = s.replaceAll("[\\s　]+", " ").trim();              // collapse incl. ideographic space
        s = s.replaceAll("\\(\\s*\\)", " ").replaceAll("[\\s　]+", " ").trim();  // drop emptied parens
        return s;
    }

    private static List<BigDecimal> numbers(String s) {
        List<BigDecimal> out = new ArrayList<>();
        Matcher m = NUMBER.matcher(s);
        while (m.find()) out.add(new BigDecimal(m.group().replace(',', '.')));
        return out;
    }
}
