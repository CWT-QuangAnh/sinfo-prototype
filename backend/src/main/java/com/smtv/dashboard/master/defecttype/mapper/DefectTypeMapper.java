package com.smtv.dashboard.master.defecttype.mapper;

import com.smtv.dashboard.master.defecttype.dto.DefectTypeDto;
import com.smtv.dashboard.master.defecttype.entity.DefectType;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/** Entity → DTO mapping via MapStruct; {@code status} and {@code causeGroup} enum→String named
 * explicitly so MapStruct does not silently fall back to {@code toString}. */
@Mapper(componentModel = "spring")
public interface DefectTypeMapper {

    @Mapping(target = "status", expression = "java(defectType.getStatus().name())")
    @Mapping(target = "causeGroup", expression = "java(defectType.getCauseGroup().name())")
    DefectTypeDto toDto(DefectType defectType);
}
