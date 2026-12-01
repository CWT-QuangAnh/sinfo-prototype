package com.smtv.dashboard.master.customer.service;

import com.smtv.dashboard.master.customer.entity.Customer;
import com.smtv.dashboard.master.customer.entity.CustomerStatus;
import com.smtv.dashboard.master.customer.repository.CustomerRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.Optional;

/**
 * Resolves a verbatim customer display name (e.g. a sheet cell like "Brother Industries") to a
 * customer master id, auto-provisioning a new ACTIVE master row when none matches. Shared by ETL
 * upserters that link raw sheet rows to the customer master.
 *
 * <p>Match order: an existing row by {@code code}, then {@code name_vi}, then {@code name_ja} — each
 * trimmed + case-insensitive, so "Brother Industries " reuses an existing "brother industries" row and
 * a Japanese-name cell links to the same master row via {@code name_ja}. A blank name resolves to
 * {@code null} (the row simply has no customer).
 *
 * <p>NOTE: {@code OqcUpserter} carries an equivalent inline copy (kept to avoid churning that verified
 * vertical); it can adopt this resolver in a later cleanup so the customer-code rule has one home.
 */
@Component
public class CustomerResolver {

    private static final Logger log = LoggerFactory.getLogger(CustomerResolver.class);

    private final CustomerRepository customerRepo;

    public CustomerResolver(CustomerRepository customerRepo) {
        this.customerRepo = customerRepo;
    }

    /** Resolve (or auto-create) the customer master id for a verbatim name. Blank → null. */
    public Long resolveOrCreate(String name) {
        if (name == null || name.isBlank()) return null;
        String trimmed = name.trim();
        return customerRepo.findByCodeTrimIgnoreCase(trimmed).map(Customer::getId)
            .or(() -> customerRepo.findByNameViTrimIgnoreCase(trimmed).map(Customer::getId))
            .or(() -> customerRepo.findByNameJaTrimIgnoreCase(trimmed).map(Customer::getId))
            .orElseGet(() -> create(trimmed));
    }

    private Long create(String name) {
        String code = customerCode(name);
        // Guard against a name→code collision with an existing row (two display names normalising to
        // the same code) before inserting — reuse it rather than violate the unique code.
        Optional<Long> byCode = customerRepo.findByCodeTrimIgnoreCase(code).map(Customer::getId);
        if (byCode.isPresent()) return byCode.get();
        Customer c = new Customer();
        c.setCode(code);
        c.setNameVi(name);
        c.setStatus(CustomerStatus.ACTIVE);
        Long id = customerRepo.save(c).getId();
        log.info("Auto-provisioned customer {} (code={}, id={})", name, code, id);
        return id;
    }

    /** Normalise a customer display name into a stable uppercase code (≤50 chars): strip diacritics,
     *  collapse runs of non-alphanumeric to a single underscore, trim edge underscores. Mirrors the
     *  OQC/IQC code rule so "Brother Industries" → "BROTHER_INDUSTRIES". */
    static String customerCode(String name) {
        String deDup = name.replace('Đ', 'D').replace('đ', 'd');   // NFD won't decompose Đ/đ — map first
        String stripped = Normalizer.normalize(deDup, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        String code = stripped.toUpperCase().replaceAll("[^A-Z0-9]+", "_").replaceAll("^_+|_+$", "");
        if (code.isEmpty()) code = "KH";
        return code.length() > 50 ? code.substring(0, 50) : code;
    }
}
