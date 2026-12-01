package com.smtv.dashboard.oqc.ingest.model;

/** One inspection-item row read from the OQC table (rows 14..43). */
public record ParsedOqcDimension(
    String code,          // item name (col B / E / I per merge geometry) — also the dimension lookup key
    int row,              // 0-based POI row of this item (natural-key stability / sample linking)
    int seq,              // col A display order (carried across a multi-row A merge)
    String groupName,     // B-anchored multi-row merge label; null when ungrouped
    String itemType,      // DIM (numeric samples) | CHECK (text samples)
    String specRaw,       // col R (e.g. "244±10", "Φ8.05±0.05", qualitative text)
    String method,        // col Z
    String pran           // col AG (parsed, currently unpersisted)
) {}
