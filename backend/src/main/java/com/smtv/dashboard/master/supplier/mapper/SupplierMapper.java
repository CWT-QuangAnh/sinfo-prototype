package com.smtv.dashboard.master.supplier.mapper;

import com.smtv.dashboard.master.supplier.dto.SupplierDto;
import com.smtv.dashboard.master.supplier.entity.Supplier;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/** Entity → DTO mapping via MapStruct. {@code status} enum→String is named explicitly so MapStruct
 * does not silently fall back to {@code toString}. */
@Mapper(componentModel = "spring")
public interface SupplierMapper {

    @Mapping(target = "status", expression = "java(supplier.getStatus().name())")
    SupplierDto toDto(Supplier supplier);
}
