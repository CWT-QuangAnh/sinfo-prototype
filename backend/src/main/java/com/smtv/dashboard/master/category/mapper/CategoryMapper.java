package com.smtv.dashboard.master.category.mapper;

import com.smtv.dashboard.master.category.dto.CategoryDto;
import com.smtv.dashboard.master.category.entity.Category;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/** Entity → DTO mapping via MapStruct; {@code status} enum→String named explicitly. */
@Mapper(componentModel = "spring")
public interface CategoryMapper {

    @Mapping(target = "status", expression = "java(category.getStatus().name())")
    CategoryDto toDto(Category category);
}
