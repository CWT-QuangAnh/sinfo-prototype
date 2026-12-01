package com.smtv.dashboard.master.supplier.dto;

import java.time.Instant;

/** API representation of a supplier. {@code status} is the enum name; {@code version} is exposed
 * so clients can echo it back on update for optimistic locking. */
public record SupplierDto(
    Long id,
    String code,
    String nameVi,
    String nameJa,
    String contactName,
    String contactEmail,
    String contactPhone,
    String address,
    String status,
    Instant createdAt,
    Instant updatedAt,
    Integer version
) {}
