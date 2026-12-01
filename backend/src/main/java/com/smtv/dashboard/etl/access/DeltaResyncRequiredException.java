package com.smtv.dashboard.etl.access;

/** Thrown when Graph returns HTTP 410 for a stale delta token; the caller must re-enumerate. */
public class DeltaResyncRequiredException extends Exception {
    public DeltaResyncRequiredException(String message) { super(message); }
}
