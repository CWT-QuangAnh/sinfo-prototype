package com.smtv.dashboard.ipqc.ingest;

import java.text.Normalizer;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Derives the machine code and inspection date from an IPQC result file's path. The share encodes
 *  these as {@code .../13. KẾT QUẢ ĐO CÔNG ĐOẠN TRƯỚC <yyyy>/<n>.MÁY <name>/<n>.THÁNG <m>/<day.month>/<file>}.
 *  Year comes from the "...TRƯỚC <yyyy>" folder (robust to the numeric prefix changing); day.month from
 *  the deepest segment that parses as one. Machines with no keyword return empty. */
public final class IpqcResultPath {
    private IpqcResultPath() {}

    private static final Pattern YEAR = Pattern.compile("đo công đoạn trước\\s*(\\d{4})");
    private static final Pattern MONTH = Pattern.compile("tháng\\s*(\\d{1,2})");
    // A "day.month" token anywhere in a path segment: a folder "7.1", a "1.4.2026" (day.month.year),
    // an embedded "...máy Jam 27.5", or a TAPE file "11.4.xlsx". Bounded so it is not part of a longer
    // number/version and not preceded by a digit/dot (which would mis-split "1.4.2026" into "4.20").
    private static final Pattern DAY_MONTH =
        Pattern.compile("(?<![0-9.])(\\d{1,2})\\.(\\d{1,2})(?![0-9])");

    /** Machine keyword (normalized) → canonical code, declaration order = match priority. */
    private static final Map<String, String> MACHINE_KEYWORDS = new LinkedHashMap<>();
    static {
        MACHINE_KEYWORDS.put("máy jam",   "JAM");
        MACHINE_KEYWORDS.put("quấn dây",  "COIL");
        MACHINE_KEYWORDS.put("lắp rắp",   "ASSY");   // sheet spells it "LẮP RẮP"
        MACHINE_KEYWORDS.put("lắp ráp",   "ASSY");
        MACHINE_KEYWORDS.put("băng dính", "TAPE");
        MACHINE_KEYWORDS.put("chân pin",  "PIN");    // folder "MÁY DẬP CHÂN PIN"
        MACHINE_KEYWORDS.put("khò",       "WELD");   // folder "MÁY KHÒ" (a.k.a. "hàn ống")
        MACHINE_KEYWORDS.put("mài",       "GRIND");  // folder "7.MÁY MÀI" (last: no other machine folder contains "mài")
    }

    public static Optional<String> machine(String path) {
        if (path == null) return Optional.empty();
        for (String seg : segments(path)) {
            String s = norm(seg);
            if (!s.contains("máy")) continue;
            for (Map.Entry<String, String> e : MACHINE_KEYWORDS.entrySet()) {
                if (s.contains(e.getKey())) return Optional.of(e.getValue());
            }
        }
        return Optional.empty();
    }

    /** TAPE now ingests only the "Bản KT đầu ca" start-of-shift checklist; the legacy multi-sheet
     *  "35AC-PFU (9h)/(13h)/(16h)" measurement workbook is deprecated. The checklist files are named
     *  "… đầu ca …", so the marker in the file path identifies the accepted form. Only consulted for
     *  TAPE paths (other machines have no such split). */
    public static boolean isTapeStartOfShiftForm(String path) {
        return path != null && norm(path).contains("đầu ca");
    }

    public static Optional<LocalDate> date(String path) {
        if (path == null) return Optional.empty();
        String p = norm(path);
        Matcher ym = YEAR.matcher(p);
        if (!ym.find()) return Optional.empty();
        int year = Integer.parseInt(ym.group(1));
        String[] segs = path.split("[/\\\\]");
        for (int i = segs.length - 1; i >= 0; i--) {
            // Search each segment (deepest first) for a day.month token: a folder "7.1", a "1.4.2026"
            // folder, a descriptive "...máy Jam 27.5", or a TAPE file "11.4.xlsx".
            String seg = Normalizer.normalize(segs[i].trim(), Normalizer.Form.NFC);
            Matcher dm = DAY_MONTH.matcher(seg);
            while (dm.find()) {
                int day = Integer.parseInt(dm.group(1));
                int month = Integer.parseInt(dm.group(2));
                if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
                    try { return Optional.of(LocalDate.of(year, month, day)); }
                    catch (Exception ignore) { /* try next match/segment */ }
                }
            }
        }
        return Optional.empty();
    }

    private static String[] segments(String path) {
        return path.split("[/\\\\]");
    }

    public static Optional<Integer> year(String path) {
        if (path == null) return Optional.empty();
        Matcher m = YEAR.matcher(norm(path));
        return m.find() ? Optional.of(Integer.parseInt(m.group(1))) : Optional.empty();
    }

    public static Optional<Integer> month(String path) {
        if (path == null) return Optional.empty();
        Matcher m = MONTH.matcher(norm(path));
        if (!m.find()) return Optional.empty();
        int mo = Integer.parseInt(m.group(1));
        return (mo >= 1 && mo <= 12) ? Optional.of(mo) : Optional.empty();
    }

    private static String norm(String s) {
        return Normalizer.normalize(s, Normalizer.Form.NFC).toLowerCase(java.util.Locale.ROOT);
    }
}
