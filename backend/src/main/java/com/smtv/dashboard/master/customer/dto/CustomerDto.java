package com.smtv.dashboard.master.customer.dto;

import java.time.Instant;

/** API representation of a customer. {@code status} is the enum name; {@code version} is exposed
 * so clients can echo it back on update for optimistic locking. */
public record CustomerDto(
    Long id,
    String code,
    String nameVi,
    String nameJa,
    String country,
    String status,
    Instant createdAt,
    Instant updatedAt,
    Integer version
) {}
