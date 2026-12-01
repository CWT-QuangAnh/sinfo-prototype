package com.smtv.dashboard.oqc.api.dto;

import java.util.List;

/** One inspection-sheet row of the OQC phiếu (snapshot of a File-2 item). */
public record OqcInspectionItemDto(
    int seq,
    String groupName,     // nullable
    String itemName,
    String specRaw,       // nullable — the "Quy cách" column
    String method,        // nullable
    String itemType,      // DIM | CHECK
    String verdict,       // OK|WARN|NG|null
    String verdictSymbol, // ○|△|✕|null
    Long drawingDimId,    // nullable — SPC link for numeric items resolved to master
    List<OqcSampleDto> samples
) {}
