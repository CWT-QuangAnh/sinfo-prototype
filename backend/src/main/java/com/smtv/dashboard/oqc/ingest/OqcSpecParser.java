package com.smtv.dashboard.oqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.ToleranceParser;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Splits an OQC combined spec string (the R:Y block, e.g. "244±10", "Φ8.05±0.05", "8.05 +0.02/-0.03",
 *  "2-4.6±0.05") into a
 *  nominal + absolute [min,max] window. OQC stores nominal and tolerance in ONE cell (unlike IQC's two
 *  cells), so the nominal is taken as the first signed decimal and the remainder is fed to the shared
 *  {@link ToleranceParser}. Empty when there is no numeric nominal OR no parseable tolerance clause —
 *  a qualitative item ("Ngoại quan") or a bare nominal ("244") yields no renderable band.
 *  <p>Two fallbacks run only after that direct read fails, so a spec that already parses is never
 *  rewritten: a one-sided "… trở xuống" upper limit, then a drawing count prefix ("2-4.6±0.05"). */
public final class OqcSpecParser {
    private OqcSpecParser() {}

    public record Spec(BigDecimal nominal, BigDecimal min, BigDecimal max) {}

    /** First signed decimal in the string — the nominal. The tolerance clause is whatever follows it. */
    private static final Pattern NOMINAL = Pattern.compile("-?[0-9]+(?:\\.[0-9]+)?");

    /** A drawing "n places of" count prefix: a leading WHOLE number joined by a hyphen to the dimension
     *  it repeats — "2-4.6±0.05", "4-Φ3.2±0.1". Taking the first number as the nominal would yield 2
     *  with an unparseable "-4.6±0.05" tolerance clause, so the item silently loses its band. Requiring
     *  an integer (no decimal point) keeps a nominal-plus-negative-deviation spec like
     *  "13.505-0.04/-0.15" out of this branch, and it is only applied as a FALLBACK after the whole
     *  string fails to parse — so a spec that already reads correctly is never rewritten. */
    private static final Pattern COUNT_PREFIX = Pattern.compile("^\\s*[0-9]+\\s*-\\s*");

    /** A one-sided UPPER spec: "&lt;value&gt;&lt;unit&gt; trở xuống" ("… or less") — "0.0098Nm trở xuống",
     *  "0.0294Ｎｍ trở xuống". The value IS the USL; the characteristic is a non-negative physical
     *  quantity (torque, resistance) so the acceptance window floors at 0 and the target nominal is 0 —
     *  the same convention {@link ToleranceParser} uses for IQC's "MAX".
     *  <p>Everything around the value must be free of digits, {@code ±} and {@code /}, so a two-sided
     *  spec that merely ENDS in the phrase ("9±6ms trở xuống") cannot match: there the leading 9 is a
     *  nominal, not a limit, and reading it as [0,9] would invent a band the drawing never stated.
     *  <p>The mirror-image "trở lên" (≥ V, no upper bound) is deliberately NOT handled — every OQC
     *  consumer requires both bounds (see {@code OqcQueryService.listSpcDimensions},
     *  {@code OqcSpcSeriesService}). Documented in {@code docs/spec/parser-mapping.md} §8.5. */
    private static final Pattern ONE_SIDED_MAX = Pattern.compile(
        "^[^0-9±/]*([0-9]+(?:\\.[0-9]+)?)[^0-9±/]*trở\\s+xuống[^0-9±/]*$", Pattern.CASE_INSENSITIVE);

    /** The same one-sided UPPER spec written with the limit word BEFORE the value: "Dưới0.0029Nm"
     *  ("under 0.0029 Nm"). Identical semantics and identical guard to {@link #ONE_SIDED_MAX} — the
     *  surroundings must hold no digit, {@code ±} or {@code /}, so a two-sided spec cannot be read as
     *  a limit. {@code UNICODE_CASE} is needed because the word carries non-ASCII letters. */
    private static final Pattern ONE_SIDED_MAX_PREFIX = Pattern.compile(
        "^[^0-9±/]*dưới[^0-9±/]*?([0-9]+(?:\\.[0-9]+)?)[^0-9±/]*$",
        Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    /** A tolerance stated as a PERCENTAGE of the nominal, optionally behind a unit: "±10%" of the
     *  "192Ω±10%" coil-resistance spec. Matched against the clause AFTER the nominal, so the leading
     *  {@code [^0-9±]*} only ever absorbs a unit symbol. The {@code %} must close the clause — anything
     *  numeric after it means the string is not a plain percent spec and we refuse rather than guess. */
    private static final Pattern PERCENT = Pattern.compile("^[^0-9±]*±\\s*([0-9]+(?:\\.[0-9]+)?)\\s*%$");

    public static Optional<Spec> parse(String specRaw) {
        if (specRaw == null || specRaw.isBlank()) return Optional.empty();
        String s = specRaw.trim();
        Optional<Spec> direct = parseFrom(s);
        if (direct.isPresent()) return direct;

        Matcher max = ONE_SIDED_MAX.matcher(s);
        if (max.matches()) {
            BigDecimal usl = new BigDecimal(max.group(1));
            return Optional.of(new Spec(BigDecimal.ZERO, BigDecimal.ZERO, usl));
        }

        Matcher under = ONE_SIDED_MAX_PREFIX.matcher(s);
        if (under.matches()) {
            BigDecimal usl = new BigDecimal(under.group(1));
            return Optional.of(new Spec(BigDecimal.ZERO, BigDecimal.ZERO, usl));
        }

        Matcher cp = COUNT_PREFIX.matcher(s);
        if (!cp.find()) return Optional.empty();
        return parseFrom(s.substring(cp.end()));
    }

    private static Optional<Spec> parseFrom(String s) {
        Matcher m = NOMINAL.matcher(s);
        if (!m.find()) return Optional.empty();
        BigDecimal nominal = new BigDecimal(m.group());
        String tolerancePart = s.substring(m.end()); // everything after the nominal
        Optional<Spec> absolute = ToleranceParser.parse(tolerancePart, nominal)
            .map(w -> new Spec(nominal, w.min(), w.max()));
        return absolute.isPresent() ? absolute : percentWindow(tolerancePart, nominal);
    }

    /** "±p%" → the absolute window {@code nominal ± |nominal|·p/100}. Kept here rather than in the
     *  shared {@link ToleranceParser} because only OQC states a spec this way (IQC holds nominal and
     *  tolerance in separate cells), and the percentage is meaningless without the nominal beside it. */
    private static Optional<Spec> percentWindow(String tolerancePart, BigDecimal nominal) {
        Matcher p = PERCENT.matcher(tolerancePart.trim());
        if (!p.matches()) return Optional.empty();
        BigDecimal t = nominal.abs().multiply(new BigDecimal(p.group(1)))
            .divide(new BigDecimal("100")); // exact: dividing by a power of ten never repeats
        return Optional.of(new Spec(nominal, nominal.subtract(t), nominal.add(t)));
    }
}
