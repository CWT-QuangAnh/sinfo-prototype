package com.smtv.dashboard.master.seed;

import com.smtv.dashboard.master.customer.entity.Customer;
import com.smtv.dashboard.master.customer.entity.CustomerStatus;
import com.smtv.dashboard.master.customer.repository.CustomerRepository;
import com.smtv.dashboard.master.seed.MasterSeedProperties.Entry;
import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.entity.SupplierStatus;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Upserts the {@link MasterSeedProperties} roster into the supplier/customer master, matched by
 * {@code code} <em>among ACTIVE rows only</em>. The config is the source of truth for {@code name_vi}
 * on every boot; {@code name_ja} is only overwritten when the config provides a non-blank value.
 * Duplicate codes within one list keep the first and are skipped with a warning (a typo must not brick
 * startup).
 *
 * <p>Matching is ACTIVE-scoped because code-uniqueness is a partial index (WHERE status = 'ACTIVE', see
 * {@code V5__partial_unique_active_code.sql}): a soft-deleted (INACTIVE) row may share a code with a
 * live one. A status-blind lookup would either update that ghost in place (leaving the seeded party
 * hidden) or match both rows and throw {@code IncorrectResultSizeDataAccessException} at startup. So a
 * code whose only match is a ghost inserts a fresh ACTIVE row — mirroring CRUD create's ACTIVE-scoped
 * duplicate rule ({@code existsByCodeAndStatus(code, ACTIVE)}).
 */
@Service
public class MasterSeedService {

    private static final Logger log = LoggerFactory.getLogger(MasterSeedService.class);

    private final SupplierRepository supplierRepo;
    private final CustomerRepository customerRepo;

    public MasterSeedService(SupplierRepository supplierRepo, CustomerRepository customerRepo) {
        this.supplierRepo = supplierRepo;
        this.customerRepo = customerRepo;
    }

    @Transactional
    public SeedResult seedSuppliers(List<Entry> entries) {
        int inserted = 0, updated = 0;
        Set<String> seen = new HashSet<>();
        for (Entry e : entries) {
            if (!seen.add(e.code().trim().toLowerCase())) {
                log.warn("master-seed: duplicate supplier code '{}' in config — keeping first, skipping", e.code());
                continue;
            }
            Supplier s = supplierRepo.findByCodeTrimIgnoreCaseAndStatus(e.code(), SupplierStatus.ACTIVE).orElse(null);
            boolean isNew = s == null;
            if (isNew) { s = new Supplier(); s.setCode(e.code().trim()); s.setStatus(SupplierStatus.ACTIVE); }
            s.setNameVi(e.nameVi());
            if (e.nameJa() != null && !e.nameJa().isBlank()) s.setNameJa(e.nameJa());
            supplierRepo.save(s);
            if (isNew) inserted++; else updated++;
        }
        return new SeedResult(inserted, updated);
    }

    @Transactional
    public SeedResult seedCustomers(List<Entry> entries) {
        int inserted = 0, updated = 0;
        Set<String> seen = new HashSet<>();
        for (Entry e : entries) {
            if (!seen.add(e.code().trim().toLowerCase())) {
                log.warn("master-seed: duplicate customer code '{}' in config — keeping first, skipping", e.code());
                continue;
            }
            Customer c = customerRepo.findByCodeTrimIgnoreCaseAndStatus(e.code(), CustomerStatus.ACTIVE).orElse(null);
            boolean isNew = c == null;
            if (isNew) { c = new Customer(); c.setCode(e.code().trim()); c.setStatus(CustomerStatus.ACTIVE); }
            c.setNameVi(e.nameVi());
            if (e.nameJa() != null && !e.nameJa().isBlank()) c.setNameJa(e.nameJa());
            customerRepo.save(c);
            if (isNew) inserted++; else updated++;
        }
        return new SeedResult(inserted, updated);
    }

    /** Per-list outcome for logging. */
    public record SeedResult(int inserted, int updated) {}
}
