package com.smtv.dashboard.btcl.ingest.model;

import java.util.List;

/** Parse result for the BTCL sheet. {@code tables} lists the stacked tables (BTCL / TTCL) whose header
 *  row the parser actually located — the upserter sync-deletes only within those, so a table lost to
 *  format drift (zero rows because its header could not be read) is never wiped from the DB. */
public record ParsedBtclFile(List<ParsedBtclRow> rows, List<String> warnings, List<String> tables) {}
