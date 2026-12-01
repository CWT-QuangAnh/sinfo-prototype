package com.smtv.dashboard.etl.audit;

/** Lifecycle of one ETL run row. PARTIAL = some rows failed but the run completed. */
public enum EtlRunStatus { RUNNING, SUCCESS, PARTIAL, FAILED }
