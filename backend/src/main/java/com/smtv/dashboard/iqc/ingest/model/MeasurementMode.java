package com.smtv.dashboard.iqc.ingest.model;

/** How a measurement workbook partitions its sample groups (col-A label semantics). */
public enum MeasurementMode {
    CAV,    // col A = cavity label "#NN"; all samples share the file-level lot (G16).
    LOTNO   // col A = lot number; cavity unmarked, lot varies per group.
}
