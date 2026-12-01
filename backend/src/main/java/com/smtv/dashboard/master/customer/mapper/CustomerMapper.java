package com.smtv.dashboard.master.customer.mapper;

import com.smtv.dashboard.master.customer.dto.CustomerDto;
import com.smtv.dashboard.master.customer.entity.Customer;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/**
 * Entity &harr; DTO mapping via MapStruct (compile-time generated, no reflection).
 *
 * <p>Reference mapper for the master modules: only the read direction (entity → DTO) is mapped
 * here — create/update build the entity explicitly in the service so audit stamps and the
 * immutable {@code code}/{@code status} rules stay in one place. {@code status} is an enum on the
 * entity and a String on the DTO; the {@code status} expression names the conversion explicitly so
 * MapStruct does not silently fall back to {@code toString}.
 */
@Mapper(componentModel = "spring")
public interface CustomerMapper {

    @Mapping(target = "status", expression = "java(customer.getStatus().name())")
    CustomerDto toDto(Customer customer);
}
