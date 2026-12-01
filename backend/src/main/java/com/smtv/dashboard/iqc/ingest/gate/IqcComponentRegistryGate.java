package com.smtv.dashboard.iqc.ingest.gate;

import com.smtv.dashboard.master.iqccomponent.repository.IqcComponentRegistryRepository;
import com.smtv.dashboard.master.supplier.service.SupplierResolver;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Ingest gate for the IQC component registry ("Mã linh kiện"). A record is processed only if its
 * component code is registered AND the record's NCC resolves to a supplier linked to that code.
 * Supplier resolution is match-only (no auto-create) so an unregistered record never pollutes the
 * supplier master. Shared by IQC arrival, IQC measurement, and mold-history ingest.
 */
@Component
public class IqcComponentRegistryGate {

    private final IqcComponentRegistryRepository repo;
    private final SupplierResolver supplierResolver;

    public IqcComponentRegistryGate(IqcComponentRegistryRepository repo, SupplierResolver supplierResolver) {
        this.repo = repo;
        this.supplierResolver = supplierResolver;
    }

    /** True when {@code (componentCode, supplierName)} matches an ACTIVE registry entry + linked NCC. */
    public boolean isRegistered(String componentCode, String supplierName) {
        if (componentCode == null || componentCode.isBlank()) return false;
        Optional<Long> supplierId = supplierResolver.resolveExisting(supplierName);
        return supplierId.isPresent()
            && repo.existsActiveByNormCodeAndSupplierId(componentCode, supplierId.get());
    }
}
