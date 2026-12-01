package com.smtv.dashboard.iqc.query;

import com.smtv.dashboard.master.component.repository.ComponentRepository;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import org.springframework.stereotype.Component;

/** Resolves master FK ids to their display codes for IQC read DTOs. */
@Component
public class MasterCodeResolver {

    private final ComponentRepository componentRepo;
    private final SupplierRepository supplierRepo;

    public MasterCodeResolver(ComponentRepository componentRepo, SupplierRepository supplierRepo) {
        this.componentRepo = componentRepo;
        this.supplierRepo = supplierRepo;
    }

    public String componentCode(Long id) {
        if (id == null) return null;
        return componentRepo.findById(id).map(c -> c.getCode()).orElse(null);
    }

    public String supplierCode(Long id) {
        if (id == null) return null;
        return supplierRepo.findById(id).map(s -> s.getCode()).orElse(null);
    }

    /** Supplier's display name (Vietnamese) for read DTOs that show NCC by name; null when unresolved. */
    public String supplierName(Long id) {
        if (id == null) return null;
        return supplierRepo.findById(id).map(s -> s.getNameVi()).orElse(null);
    }
}
