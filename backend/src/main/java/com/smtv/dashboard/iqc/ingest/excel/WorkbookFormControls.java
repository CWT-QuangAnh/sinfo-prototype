package com.smtv.dashboard.iqc.ingest.excel;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Reads a worksheet's legacy Form Control checkboxes straight from the workbook's OOXML parts.
 *
 * <p>POI does not surface legacy form controls as cell values, so the part graph is walked directly:
 * the worksheet's {@code <control>} elements give each checkbox an anchor row + a relationship to its
 * {@code ctrlProps/ctrlPropN.xml} (carrying {@code checked="Checked"}); the sibling {@code vmlDrawing}
 * gives each checkbox its visible label, joined to the controls by document order.
 *
 * <p>Returned in document order so callers can apply first-occurrence-wins rules against the stacked
 * duplicate copies real factory templates leave behind. Any parse problem yields an empty list rather
 * than throwing, so callers can fall back gracefully.
 */
final class WorkbookFormControls {

    /** One checkbox: its visible label, 0-based anchor row, and whether it is ticked. */
    record Checkbox(String label, int anchorRow, boolean checked) {}

    private static final Pattern SHEET     = Pattern.compile("<sheet name=\"([^\"]+)\"[^>]*r:id=\"(rId\\d+)\"");
    private static final Pattern REL       = Pattern.compile("Id=\"(rId\\d+)\"[^>]*Target=\"([^\"]+)\"");
    private static final Pattern CONTROL   = Pattern.compile("<control\\b.*?</control>", Pattern.DOTALL);
    private static final Pattern CTRL_RID  = Pattern.compile("r:id=\"(rId\\d+)\"");
    private static final Pattern CTRL_ROW  = Pattern.compile("<from>.*?<xdr:row>(\\d+)</xdr:row>", Pattern.DOTALL);
    private static final Pattern VML_SHAPE = Pattern.compile("<v:shape\\b.*?</v:shape>", Pattern.DOTALL);
    private static final Pattern VML_TEXT  = Pattern.compile("<v:textbox.*?>(.*?)</v:textbox>", Pattern.DOTALL);
    private static final Pattern TAG       = Pattern.compile("<[^>]+>");

    private WorkbookFormControls() {}

    /**
     * @param xlsm      raw workbook bytes
     * @param sheetName the sheet whose checkboxes are wanted
     * @return the sheet's checkboxes in document order, or an empty list when the workbook, sheet,
     *         or parts are missing/unreadable (never throws)
     */
    static List<Checkbox> read(byte[] xlsm, String sheetName) {
        if (xlsm == null || sheetName == null) return List.of();
        try {
            Map<String, String> parts = unzipXmlParts(xlsm);

            String worksheetPart = resolveWorksheetPart(parts, sheetName);
            if (worksheetPart == null) return List.of();

            String sheetXml = parts.get(worksheetPart);
            String partFile = worksheetPart.substring(worksheetPart.lastIndexOf('/') + 1);
            Map<String, String> sheetRels = parseRels(parts.get("xl/worksheets/_rels/" + partFile + ".rels"));

            String vmlPart = sheetRels.values().stream()
                .map(t -> normalize("xl/worksheets/", t))
                .filter(p -> p.contains("vmlDrawing"))
                .findFirst().orElse(null);
            List<String> labels = vmlPart == null ? List.of() : parseVmlLabels(parts.get(vmlPart));

            List<Checkbox> out = new ArrayList<>();
            int idx = 0;
            Matcher ctl = CONTROL.matcher(sheetXml);
            while (ctl.find()) {
                String c = ctl.group();
                String label = idx < labels.size() ? labels.get(idx) : "";
                idx++;
                Matcher rowM = CTRL_ROW.matcher(c);
                if (!rowM.find()) continue;
                int row = Integer.parseInt(rowM.group(1));

                boolean checked = false;
                Matcher ridM = CTRL_RID.matcher(c);
                if (ridM.find()) {
                    String ctrlPropPart = sheetRels.get(ridM.group(1));
                    if (ctrlPropPart != null)
                        checked = isChecked(parts.get(normalize("xl/worksheets/", ctrlPropPart)));
                }
                out.add(new Checkbox(label, row, checked));
            }
            return out;
        } catch (Exception e) {
            return List.of();
        }
    }

    private static Map<String, String> unzipXmlParts(byte[] xlsm) throws Exception {
        Map<String, String> out = new HashMap<>();
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(xlsm))) {
            ZipEntry e;
            while ((e = zis.getNextEntry()) != null) {
                String name = e.getName();
                // Only the parts we walk: workbook graph, worksheets, ctrlProps, vmlDrawings.
                if (name.endsWith(".xml") || name.endsWith(".rels") || name.endsWith(".vml")) {
                    out.put(name, new String(zis.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
                }
            }
        }
        return out;
    }

    /** Maps the requested sheet name to its {@code xl/worksheets/sheetN.xml} part via the workbook rels. */
    private static String resolveWorksheetPart(Map<String, String> parts, String sheetName) {
        String wb = parts.get("xl/workbook.xml");
        Map<String, String> wbRels = parseRels(parts.get("xl/_rels/workbook.xml.rels"));
        if (wb == null) return null;
        Matcher m = SHEET.matcher(wb);
        while (m.find()) {
            if (m.group(1).equals(sheetName)) {
                String target = wbRels.get(m.group(2));
                return target == null ? null : normalize("xl/", target);
            }
        }
        return null;
    }

    private static Map<String, String> parseRels(String relsXml) {
        Map<String, String> out = new HashMap<>();
        if (relsXml == null) return out;
        Matcher m = REL.matcher(relsXml);
        while (m.find()) out.put(m.group(1), m.group(2));
        return out;
    }

    private static List<String> parseVmlLabels(String vml) {
        List<String> out = new ArrayList<>();
        if (vml == null) return out;
        Matcher shapes = VML_SHAPE.matcher(vml);
        while (shapes.find()) {
            Matcher tb = VML_TEXT.matcher(shapes.group());
            out.add(tb.find() ? TAG.matcher(tb.group(1)).replaceAll("").replaceAll("\\s+", " ").trim() : "");
        }
        return out;
    }

    private static boolean isChecked(String ctrlPropXml) {
        return ctrlPropXml != null && ctrlPropXml.contains("checked=\"Checked\"");
    }

    /** Resolves a relationship Target (possibly "../foo/bar") against a base dir into a zip part path. */
    private static String normalize(String baseDir, String target) {
        String combined = baseDir + target;
        java.util.Deque<String> stack = new java.util.ArrayDeque<>();
        for (String seg : combined.split("/")) {
            if (seg.equals("..")) stack.pollLast();
            else if (!seg.equals(".") && !seg.isEmpty()) stack.addLast(seg);
        }
        return String.join("/", stack);
    }
}
