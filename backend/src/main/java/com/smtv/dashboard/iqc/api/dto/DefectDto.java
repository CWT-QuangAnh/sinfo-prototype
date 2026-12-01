package com.smtv.dashboard.iqc.api.dto;

/** One row of the authoritative embedded defect log (VN rows 8–14) — the Log tab's source. */
public record DefectDto(
    int ordinal,
    String position,    // Vị Trí Bản Vẽ
    String specRaw,     // Kích Thước, e.g. "2.73 ±0.03"
    String phenomenon,  // Hiện Tượng (may be null)
    Integer code,       // Mã lỗi: 201 (△) / 202 (✕)
    String scope,       // Phạm vi (may be null)
    Integer count,      // Số vụ
    int sheetPage       // 1-based matrix page of this defect's position — the Log "Trang" column (G11)
) {}
