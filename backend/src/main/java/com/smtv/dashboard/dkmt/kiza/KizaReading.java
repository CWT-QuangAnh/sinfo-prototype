package com.smtv.dashboard.dkmt.kiza;

/** A single area's latest reading from Kiza. A null field means no fresh datapoint in the
 *  query window — the caller must keep the previous DB value rather than clearing it. */
public record KizaReading(Double temperature, Double humidity) {}
