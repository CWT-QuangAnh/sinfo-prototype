package com.smtv.dashboard.oqc.api.dto;

/**
 * One option of the OQC lots-list "Mã linh kiện" filter, sourced from the {@code oqc_products}
 * registry (the curated whitelist) — every ACTIVE product, not just the components that happen to
 * have ingested lots. {@code componentCode} is the registry Mã linh kiện (e.g. "D23A13097013"),
 * {@code customerPartCode} the Mã phía KH (e.g. "D02PYJ001"); the dropdown labels each option
 * {@code componentCode — customerPartCode} and filters the lot list by {@code customerPartCode}
 * (matched to {@code oqc_lots.part_no} dash-/case-insensitively). {@code customerPartCode} is the
 * stable, unique value/key — the SPC pane keeps its own component-id selector.
 */
public record OqcProductOptionDto(String componentCode, String customerPartCode, String model) {}
