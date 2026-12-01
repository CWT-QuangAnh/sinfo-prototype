package com.smtv.dashboard.oqc.query;

import com.smtv.dashboard.master.component.repository.ComponentRepository;
import com.smtv.dashboard.master.customer.repository.CustomerRepository;
import org.springframework.stereotype.Component;

/** Resolves master FK ids to their display codes for OQC read DTOs. */
@Component
public class OqcMasterCodeResolver {

    private final ComponentRepository componentRepo;
    private final CustomerRepository customerRepo;

    public OqcMasterCodeResolver(ComponentRepository componentRepo, CustomerRepository customerRepo) {
        this.componentRepo = componentRepo;
        this.customerRepo = customerRepo;
    }

    public String componentCode(Long id) {
        if (id == null) return null;
        return componentRepo.findById(id).map(c -> c.getCode()).orElse(null);
    }

    /** The customer's own part number for a component — stored in {@code components.drawing_no}
     *  (the parens-stripped K5 code from the OQC sheet, e.g. {@code D23A13097013B}). Null when the
     *  component carries no customer code. */
    public String customerPartNo(Long componentId) {
        if (componentId == null) return null;
        return componentRepo.findById(componentId).map(c -> c.getDrawingNo()).orElse(null);
    }

    public String customerCode(Long id) {
        if (id == null) return null;
        return customerRepo.findById(id).map(c -> c.getCode()).orElse(null);
    }

    public String customerName(Long id) {
        if (id == null) return null;
        return customerRepo.findById(id).map(c -> c.getNameVi()).orElse(null);
    }
}
