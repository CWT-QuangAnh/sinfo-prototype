package com.smtv.dashboard.ipqc.export;

import java.util.Map;

/**
 * Display name, default reading-column count and form code for one IPQC machine.
 * These presentation facts live in the frontend's {@code pages/ipqc/ipqcConfig.ts} — the phiếu header
 * renders "Mã quản lý" from there, not from the lot row — so the customer-facing workbook mirrors
 * them here rather than widening {@code IpqcLotDetailDto} with presentation strings.
 *
 * <p>Deliberately NO machine number: "Số máy" identifies which physical machine ran one phiếu, so it
 * belongs to the lot and comes from the workbook header. A per-machine constant here would make every
 * COIL report claim máy 052.
 *
 * <p>An unknown code degrades to itself with no default width, so a machine added to the "Mã IPQC"
 * registry before this table is updated still exports.
 */
public record IpqcMachineInfo(String code, String name, int defaultReads, String form) {

    private static final String DASH = "—";

    private static final Map<String, IpqcMachineInfo> BY_CODE = Map.of(
        "JAM",  new IpqcMachineInfo("JAM",  "Máy Jam", 8, "F01-Q-PR-PR-012"),
        "COIL", new IpqcMachineInfo("COIL", "Máy quấn dây đồng", 8, "F01-Q-PR-PR-010"),
        "WELD", new IpqcMachineInfo("WELD", "Máy khò dây", 10, DASH),
        "PIN",  new IpqcMachineInfo("PIN",  "Máy dập chân pin", 10, "F07-G-QC-PR-008"),
        "ASSY", new IpqcMachineInfo("ASSY", "Máy lắp ráp", 7, DASH),
        "TAPE", new IpqcMachineInfo("TAPE", "Máy quấn băng dính", 9, "F01-Q-PR-PR-020"),
        "GRIND", new IpqcMachineInfo("GRIND", "Máy mài", 10, "F02-Q-QC-PR-001"));

    public static IpqcMachineInfo of(String code) {
        if (code == null) return new IpqcMachineInfo(DASH, DASH, 0, DASH);
        return BY_CODE.getOrDefault(code, new IpqcMachineInfo(code, code, 0, DASH));
    }
}
