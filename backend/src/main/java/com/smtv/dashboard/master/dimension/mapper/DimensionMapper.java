package com.smtv.dashboard.master.dimension.mapper;

import com.smtv.dashboard.master.dimension.dto.DimensionDto;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/** Entity → DTO mapping via MapStruct; {@code status} enum→String named explicitly. */
@Mapper(componentModel = "spring")
public interface DimensionMapper {

    @Mapping(target = "status", expression = "java(dimension.getStatus().name())")
    DimensionDto toDto(DrawingDimension dimension);
}
