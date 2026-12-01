package com.smtv.dashboard.master.seed;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.util.List;

/**
 * Config-driven roster of suppliers (NCC) and customers under {@code smtv.master-seed}, applied on
 * startup by {@link MasterSeedRunner} before ETL polling begins. Each entry is upserted by
 * {@code code}; {@code nameJa} is optional (display-only). {@code enabled} defaults to true.
 */
@ConfigurationProperties(prefix = "smtv.master-seed")
@Validated
public record MasterSeedProperties(
    Boolean enabled,
    List<@Valid Entry> suppliers,
    List<@Valid Entry> customers
) {
    public MasterSeedProperties {
        if (enabled == null) enabled = true;
        if (suppliers == null) suppliers = List.of();
        if (customers == null) customers = List.of();
    }

    /** One roster row: {@code code} + {@code nameVi} required, {@code nameJa} optional. */
    public record Entry(@NotBlank String code, @NotBlank String nameVi, String nameJa) {}
}
