package com.smtv.dashboard.master.oqcproduct.mapper;

import com.smtv.dashboard.master.oqcproduct.dto.OqcProductDto;
import com.smtv.dashboard.master.oqcproduct.entity.OqcProduct;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring")
public interface OqcProductMapper {

    @Mapping(target = "status", expression = "java(p.getStatus().name())")
    OqcProductDto toDto(OqcProduct p);
}
