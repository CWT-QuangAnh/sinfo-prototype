package com.smtv.dashboard.master.component.dto;

import java.time.Instant;

/** API representation of a component. The FK ids are expanded with the related master codes
 * ({@code supplierCode}, {@code categoryCode}, {@code customerCode}) resolved by the service.
 * {@code status} is the enum name; {@code version} for OCC. */
public record ComponentDto(
    Long id,
    String code,
    String nameVi,
    String nameJa,
    String drawingNo,
    Long supplierId,
    String supplierCode,
    Long categoryId,
    String categoryCode,
    Long customerId,
    String customerCode,
    String status,
    Instant createdAt,
    Instant updatedAt,
    Integer version
) {}
