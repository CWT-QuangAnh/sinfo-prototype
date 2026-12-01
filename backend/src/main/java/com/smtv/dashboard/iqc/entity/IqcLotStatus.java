package com.smtv.dashboard.iqc.entity;

/** Lot verdict, derived from the per-dimension verdicts: PENDING = no dimension measured; NG = any
 *  dimension NG; otherwise OK. PARTIAL_OK is legacy — no longer produced by ingest (kept for the
 *  schema CHECK constraint and any pre-existing rows), a mixed lot is now simply NG. */
public enum IqcLotStatus { PENDING, OK, NG, PARTIAL_OK }
