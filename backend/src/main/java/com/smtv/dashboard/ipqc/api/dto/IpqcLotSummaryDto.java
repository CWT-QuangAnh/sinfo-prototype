package com.smtv.dashboard.ipqc.api.dto;

import java.time.LocalDate;

public record IpqcLotSummaryDto(
        Long id,
        String machine,
        String sku,
        String model,
        LocalDate inspectionDate,
        String shift,
        /** Which physical machine produced the phiếu ("052"). "" when the sheet and file name give none. */
        String machineNo,
        String operator,
        String verdict,
        /** Count of Sát NG (△) dimensions in this lot — surfaced as the list's "Sát NG" column. */
        int warnCount) {
}
