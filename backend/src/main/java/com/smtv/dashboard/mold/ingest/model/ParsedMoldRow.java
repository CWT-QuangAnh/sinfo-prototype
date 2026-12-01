package com.smtv.dashboard.mold.ingest.model;

import java.math.BigDecimal;
import java.util.List;

/** One active mold (a merged TOP+BOTTOM pair). status is CANONICAL (OK | WARN | EXPIRED | UNTRACKED),
 *  derived server-side. usageRatio is null for UNTRACKED molds. topRowIndex is the 0-based POI index of
 *  the TOP row. usagePoints is the parsed monthly usage grid (empty for the active path, which ignores
 *  it; populated and persisted only for the retired sheet). */
public record ParsedMoldRow(
    Integer stt,
    String supplierName,
    String drawingCode,
    String drawingCodeAlt,
    String designChange,
    String partName,
    String model,
    String partType,
    String assetNo,
    Integer cavCount,
    String randCavText,
    Long shotsCap,
    Long pcsCap,
    Long receivedPcs,
    BigDecimal usageRatio,
    String statusText,
    String status,
    int topRowIndex,
    List<MoldUsagePoint> usagePoints) {}
