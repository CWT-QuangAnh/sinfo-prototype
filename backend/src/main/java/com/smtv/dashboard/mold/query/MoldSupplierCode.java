package com.smtv.dashboard.mold.query;

import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.entity.SupplierStatus;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;

import java.util.HashMap;
import java.util.Map;

/** Resolves a retired mold's supplier CODE from its stored supplier NAME. mold_retired_log has no
 *  supplier_id (append-only log), so the code is matched by name (vi/ja, trim + case-insensitive)
 *  against the ACTIVE supplier master — mirroring how SupplierResolver bound the active lifespans. */
final class MoldSupplierCode {

    private MoldSupplierCode() {}

    /** normalized supplier name (vi or ja) -> code, for ACTIVE suppliers only. */
    static Map<String, String> codeByName(SupplierRepository supplierRepo) {
        Map<String, String> map = new HashMap<>();
        for (Supplier s : supplierRepo.findAll()) {
            if (s.getStatus() != SupplierStatus.ACTIVE) continue;
            if (s.getNameVi() != null) map.putIfAbsent(norm(s.getNameVi()), s.getCode());
            if (s.getNameJa() != null) map.putIfAbsent(norm(s.getNameJa()), s.getCode());
        }
        return map;
    }

    /** Looks up a code by supplier name; null when the name is blank or unmatched (FE falls back to name). */
    static String lookup(Map<String, String> codeByName, String supplierName) {
        String key = norm(supplierName);
        return key == null ? null : codeByName.get(key);
    }

    private static String norm(String s) {
        return (s == null || s.isBlank()) ? null : s.trim().toLowerCase();
    }
}
