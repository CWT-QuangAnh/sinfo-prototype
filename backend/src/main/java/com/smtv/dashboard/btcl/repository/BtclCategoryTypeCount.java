package com.smtv.dashboard.btcl.repository;

/** Closed projection: grouped incident counts by defect category (nullable) and table type. */
public interface BtclCategoryTypeCount {
    String getCategory();   // defect_category enum string, may be null
    String getType();       // BTCL | TTCL
    long getCnt();
}
