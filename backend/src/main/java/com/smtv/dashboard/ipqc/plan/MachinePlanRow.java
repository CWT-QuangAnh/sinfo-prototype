package com.smtv.dashboard.ipqc.plan;

/**
 * A single machine's planned vs. actual inspection count for one month.
 *
 * @param planMonth   "yyyy-MM" (e.g. "2026-05")
 * @param machine     canonical machine key: JAM, COIL, ASSY, WELD, GRIND, TAPE, PIN
 * @param plannedCount plan value from the "Kế hoạch" row
 * @param actualCount  actual value from the "Tổng" row (or nearest numeric row above Kế hoạch)
 */
public record MachinePlanRow(String planMonth, String machine, int plannedCount, int actualCount) {}
