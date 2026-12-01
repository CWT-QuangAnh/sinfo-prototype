package com.smtv.dashboard.plan.dto;

/**
 * One lô behind a Block-06 day cell. Deliberately vertical-neutral: the two feeds carry different
 * column names for the same four ideas, so the drill-down renders ONE table and the caller labels the
 * headers per vertical, rather than the API growing two near-identical shapes.
 *
 * <pre>
 *            IQC (iqc_arrivals)          OQC (oqc_arrivals)
 *  code      drawing_code (Mã linh kiện) drawing_no (Mã hàng)
 *  code2     — (null)                    model (mã thứ hai của cùng một mặt hàng)
 *  name      description                 customer_part_no (tên/model KH)
 *  partner   supplier_name (NCC)         customer_code (KH)
 *  ref       id_no                       line_code (Line)
 *  qty       qty_actual ?: qty_plan      pro_qty
 * </pre>
 *
 * <p>An OQC line carries TWO codes for the same item (mã bản vẽ + model), so they share one column
 * instead of one column each: they identify the same thing, and splitting them reads as two items.
 * IQC has a single code, so {@code code2} is null there and the column shows one line.
 *
 * {@code status} is an i18n token — "OK" / "NG" / "CHECKING" / "PENDING" — never localized here.
 * PENDING (blank source cell) is its own token rather than being folded into CHECKING: "chưa có kết
 * quả" and "đang kiểm tra" are different states, and only the latter counts as đang đo on the row above.
 */
public record PlanDayLotDto(
    String code,
    String code2,
    String name,
    String partner,
    String ref,
    Integer qty,
    String status
) {}
