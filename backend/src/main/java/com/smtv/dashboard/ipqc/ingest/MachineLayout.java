package com.smtv.dashboard.ipqc.ingest;

import java.util.Optional;

/** Per-machine layout knobs for the header-anchored result parser. */
public enum MachineLayout {
    // modelFromTitle: JAM/COIL carry the real model in the sheet title ("… MÁY JAM MODEL MCA-15TL"),
    // while their "Tên bản vẽ" label holds the drawing NAME (e.g. "LEAD WIRE ASSY 15TL-011"), not the
    // model. ASSY/TAPE instead carry the model in a proper "Tên Model :" label, so they read the label.
    // shiftColumn: the GIO_COLUMN machines pivot rows by a shift column — "Giờ" (ASSY) or "Tần suất"
    // (TAPE's start-of-shift checklist, where each item repeats per 9h/13h/16h frequency).
    // footerInspectorLabel: which footer signature column holds this machine's per-lot inspector. Most
    // machines sign the "Kiểm tra" box, but máy lắp ráp (ASSY) and máy quấn dây đồng (COIL) record the
    // inspector in the "Lập" box instead — the "Kiểm tra" box there is a fixed reviewer, not the inspector.
    JAM (ShiftMode.SHEET_SUFFIX, false, "mã bản vẽ", "tên bản vẽ", true,  null,      "kiểm tra"),
    COIL(ShiftMode.SHEET_SUFFIX, true,  "mã bản vẽ", "tên bản vẽ", true,  null,      "lập"),
    ASSY(ShiftMode.GIO_COLUMN,   true,  "mã model",  "tên model",  false, "giờ",     "lập"),
    TAPE(ShiftMode.GIO_COLUMN,   true,  "mã model",  "tên model",  false, "tần suất", "kiểm tra");

    public enum ShiftMode { SHEET_SUFFIX, GIO_COLUMN }

    private final ShiftMode shiftMode;
    private final boolean hasStdColumn;
    private final String skuLabel;
    private final String modelLabel;
    private final boolean modelFromTitle;
    private final String shiftColumn;
    private final String footerInspectorLabel;

    MachineLayout(ShiftMode shiftMode, boolean hasStdColumn, String skuLabel, String modelLabel,
                  boolean modelFromTitle, String shiftColumn, String footerInspectorLabel) {
        this.shiftMode = shiftMode;
        this.hasStdColumn = hasStdColumn;
        this.skuLabel = skuLabel;
        this.modelLabel = modelLabel;
        this.modelFromTitle = modelFromTitle;
        this.shiftColumn = shiftColumn;
        this.footerInspectorLabel = footerInspectorLabel;
    }

    public ShiftMode shiftMode() { return shiftMode; }
    public boolean hasStdColumn() { return hasStdColumn; }
    public String skuLabel() { return skuLabel; }
    public String modelLabel() { return modelLabel; }
    public boolean modelFromTitle() { return modelFromTitle; }
    /** Header keyword of the shift column for GIO_COLUMN machines (null for SHEET_SUFFIX). */
    public String shiftColumn() { return shiftColumn; }
    /** The footer signature column ("kiểm tra" or "lập", normalized) holding this machine's inspector. */
    public String footerInspectorLabel() { return footerInspectorLabel; }

    public static Optional<MachineLayout> of(String machineCode) {
        if (machineCode == null) return Optional.empty();
        try { return Optional.of(valueOf(machineCode)); }
        catch (IllegalArgumentException e) { return Optional.empty(); }
    }
}
