package com.smtv.dashboard.master.employee.mapper;

import com.smtv.dashboard.master.employee.dto.EmployeeDto;
import com.smtv.dashboard.master.employee.entity.Employee;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/** Entity → DTO mapping via MapStruct; {@code status} enum→String named explicitly. */
@Mapper(componentModel = "spring")
public interface EmployeeMapper {

    @Mapping(target = "status", expression = "java(employee.getStatus().name())")
    EmployeeDto toDto(Employee employee);
}
