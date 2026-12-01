package com.smtv.dashboard.ipqc.api.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record IpqcLotDetailDto(
        Long id,
        String machine,
        String sku,
        String model,
        LocalDate inspectionDate,
        String shift,
        String operator,
        String verdict,
        String formCode,
        String machineNo,
        String confirmedBy,
        // PIN only — the two "Bản vẽ …" header labels. Null elsewhere, and pinDrawingNo is null when
        // the sheet left that label blank; the header shows a dash rather than borrowing the other one.
        String bobinDrawingNo,
        String pinDrawingNo,
        List<IpqcItemDto> items,
        // Machine-specific lot-level fields (GRIND lot no, ...); null when the lot has none.
        Map<String, Object> extra) {
}
