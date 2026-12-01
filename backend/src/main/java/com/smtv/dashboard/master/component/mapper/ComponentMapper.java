package com.smtv.dashboard.master.component.mapper;

import com.smtv.dashboard.master.component.dto.ComponentDto;
import com.smtv.dashboard.master.component.entity.Component;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/**
 * Entity → DTO mapping via MapStruct. The three related master codes are not on the entity (it
 * stores only FK ids), so the service resolves them and passes them in as method parameters; the
 * {@code @Mapping(source = ...)} lines bind those parameters onto the DTO. {@code status} enum→String
 * is named explicitly so MapStruct does not silently fall back to {@code toString}.
 */
@Mapper(componentModel = "spring")
public interface ComponentMapper {

    @Mapping(target = "status", expression = "java(component.getStatus().name())")
    @Mapping(target = "supplierCode", source = "supplierCode")
    @Mapping(target = "categoryCode", source = "categoryCode")
    @Mapping(target = "customerCode", source = "customerCode")
    ComponentDto toDto(Component component, String supplierCode, String categoryCode, String customerCode);
}
