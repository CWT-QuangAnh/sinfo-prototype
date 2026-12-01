package com.smtv.dashboard.master.line.mapper;

import com.smtv.dashboard.master.line.dto.LineDto;
import com.smtv.dashboard.master.line.entity.Line;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/** Entity → DTO mapping via MapStruct; {@code status} enum→String named explicitly. */
@Mapper(componentModel = "spring")
public interface LineMapper {

    @Mapping(target = "status", expression = "java(line.getStatus().name())")
    LineDto toDto(Line line);
}
