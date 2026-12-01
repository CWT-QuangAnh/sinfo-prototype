package com.smtv.dashboard.master.supplier.service;

import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.entity.SupplierStatus;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.Optional;

/**
 * Resolves a verbatim supplier (NCC) display name (e.g. a sheet cell like "MBV") to a supplier master
 * id, auto-provisioning a new ACTIVE master row when none matches. Shared by ETL upserters that link
 * raw sheet rows to the supplier master — the sibling of {@code CustomerResolver}.
 *
 * <p>Match order: an existing row by {@code code}, then {@code name_vi}, then {@code name_ja} — each
 * trimmed + case-insensitive, so "MBV " reuses an existing "mbv" row and a Japanese-name cell links to
 * the same master row via {@code name_ja}. A blank name resolves to {@code null} (the row has no
 * supplier).
 *
 * <p>NOTE: {@code IqcUpserter} carries an equivalent inline copy (kept to avoid churning that verified
 * vertical); it can adopt this resolver in a later cleanup so the supplier-code rule has one home.
 */
@Component
public class SupplierResolver {

    private static final Logger log = LoggerFactory.getLogger(SupplierResolver.class);

    private final SupplierRepository supplierRepo;

    public SupplierResolver(SupplierRepository supplierRepo) {
        this.supplierRepo = supplierRepo;
    }

    /** Resolve (or auto-create) the supplier master id for a verbatim name. Blank → null. */
    public Long resolveOrCreate(String name) {
        return resolveExisting(name).orElseGet(() -> {
            if (name == null || name.isBlank()) return null;
            return create(name.trim());
        });
    }

    /** Match-only resolution (NO auto-create): existing supplier id by code → name_vi → name_ja
     *  (trimmed + case-insensitive). Blank/unknown → empty. Used by the IQC registry ingest gate,
     *  which must never create a supplier for an unregistered record. */
    public java.util.Optional<Long> resolveExisting(String name) {
        if (name == null || name.isBlank()) return java.util.Optional.empty();
        String trimmed = name.trim();
        return supplierRepo.findByCodeTrimIgnoreCase(trimmed).map(Supplier::getId)
            .or(() -> supplierRepo.findByNameViTrimIgnoreCase(trimmed).map(Supplier::getId))
            .or(() -> supplierRepo.findByNameJaTrimIgnoreCase(trimmed).map(Supplier::getId));
    }

    private Long create(String name) {
        String code = supplierCode(name);
        // Guard against a name→code collision with an existing row (two display names normalising to
        // the same code) before inserting — reuse it rather than violate the unique code.
        Optional<Long> byCode = supplierRepo.findByCodeTrimIgnoreCase(code).map(Supplier::getId);
        if (byCode.isPresent()) return byCode.get();
        Supplier s = new Supplier();
        s.setCode(code);
        s.setNameVi(name);
        s.setStatus(SupplierStatus.ACTIVE);
        Long id = supplierRepo.save(s).getId();
        log.info("Auto-provisioned supplier {} (code={}, id={})", name, code, id);
        return id;
    }

    /** Normalise a supplier display name into a stable uppercase code (≤50 chars): strip diacritics,
     *  collapse runs of non-alphanumeric to a single underscore, trim edge underscores. Mirrors the
     *  IQC code rule so "FUJI PLA" → "FUJI_PLA". */
    static String supplierCode(String name) {
        String deDup = name.replace('Đ', 'D').replace('đ', 'd');   // NFD won't decompose Đ/đ — map first
        String stripped = Normalizer.normalize(deDup, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        String code = stripped.toUpperCase().replaceAll("[^A-Z0-9]+", "_").replaceAll("^_+|_+$", "");
        if (code.isEmpty()) code = "NCC";
        return code.length() > 50 ? code.substring(0, 50) : code;
    }
}
