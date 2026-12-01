package com.smtv.dashboard.ipqc.query;

import java.time.LocalDate;

/** One point of the IPQC Cpk/X̄-over-time series — a single lot's per-lot capability.
 *  {@code lotId} identifies the contributing lot: (date, shift) does NOT, since a machine
 *  can run the same sku several times in one shift, so a client marking "the lot I am
 *  viewing" must match on the id.
 *  Only {@code cpk} is nullable (when that lot's group has no variation / no computable
 *  capability); {@code mean} is always present since every group has at least one
 *  {@code NOT NULL} measurement value. */
public record IpqcSpcTrendPoint(Long lotId, LocalDate date, String shift, Double cpk, Double mean, int n) {}
