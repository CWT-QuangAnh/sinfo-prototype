package com.smtv.dashboard.btcl.api.dto;

import java.util.List;

/** Shape matches BlockBtcl.BtclData (ratio + rows[{category,btcl,ttcl}] + total). */
public record BtclSummaryDto(double ratio, List<CategoryRow> rows, Total total) {
    public record CategoryRow(String category, int btcl, int ttcl) {}
    public record Total(int btcl, int ttcl) {}
}
