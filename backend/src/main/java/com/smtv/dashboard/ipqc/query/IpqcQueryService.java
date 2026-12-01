package com.smtv.dashboard.ipqc.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.ipqc.api.dto.IpqcItemDto;
import com.smtv.dashboard.ipqc.api.dto.IpqcLotDetailDto;
import com.smtv.dashboard.ipqc.api.dto.IpqcLotSummaryDto;
import com.smtv.dashboard.ipqc.api.dto.IpqcSkuDto;
import com.smtv.dashboard.ipqc.entity.IpqcInspectionItem;
import com.smtv.dashboard.ipqc.entity.IpqcLot;
import com.smtv.dashboard.ipqc.entity.IpqcResultFilter;
import com.smtv.dashboard.ipqc.entity.IpqcMeasurement;
import com.smtv.dashboard.ipqc.repository.IpqcInspectionItemRepository;
import com.smtv.dashboard.ipqc.repository.IpqcLotRepository;
import com.smtv.dashboard.ipqc.repository.IpqcMeasurementRepository;
import com.smtv.dashboard.master.ipqccode.repository.IpqcCodeRegistryRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Read-side assembly for IPQC lots. No writes. */
@Service
public class IpqcQueryService {

    private final IpqcLotRepository lotRepo;
    private final IpqcInspectionItemRepository itemRepo;
    private final IpqcMeasurementRepository measRepo;
    private final IpqcCodeRegistryRepository codeRepo;

    public IpqcQueryService(IpqcLotRepository lotRepo,
                            IpqcInspectionItemRepository itemRepo,
                            IpqcMeasurementRepository measRepo,
                            IpqcCodeRegistryRepository codeRepo) {
        this.lotRepo = lotRepo;
        this.itemRepo = itemRepo;
        this.measRepo = measRepo;
        this.codeRepo = codeRepo;
    }

    @Transactional(readOnly = true)
    public Page<IpqcLotSummaryDto> list(String machine, String sku, String model,
                                        LocalDate from, LocalDate to,
                                        IpqcResultFilter result,
                                        Pageable pageable) {
        String resultName = result == null ? null : result.name();
        return lotRepo.search(machine, sku, model, from, to, resultName, pageable)
                .map(this::toSummary);
    }

    /**
     * Registered drawing codes (+ model) for a machine, for the filter dropdown. Sourced from the
     * ACTIVE "Mã IPQC" registry entries of that machine — NOT from ingested lots — so the dropdown
     * lists every whitelisted code, including ones that have no measurements yet. One row per entry:
     * a PIN code split per bobin appears once per model, and the dropdown filters on (sku, model).
     */
    @Transactional(readOnly = true)
    public List<IpqcSkuDto> skus(String machine) {
        if (machine == null || machine.isBlank()) return List.of();
        return codeRepo.findActiveByMachineOrderByCode(machine).stream()
                .map(e -> new IpqcSkuDto(e.getCode(), e.getModel()))
                .toList();
    }

    @Transactional(readOnly = true)
    public IpqcLotDetailDto detail(Long id) {
        IpqcLot lot = lotRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("IpqcLot", id));

        List<IpqcInspectionItem> items = itemRepo.findByLotIdOrderByOrdinal(id);
        List<IpqcItemDto> itemDtos = items.stream()
                .map(item -> toItemDto(item))
                .toList();

        return new IpqcLotDetailDto(
                lot.getId(),
                lot.getMachine(),
                lot.getSku(),
                lot.getModel(),
                lot.getInspectionDate(),
                displayShift(lot),
                lot.getOperator(),
                lot.getVerdict(),
                lot.getFormCode(),
                lot.getMachineNo(),
                lot.getConfirmedBy(),
                lot.getBobinDrawingNo(),
                lot.getPinDrawingNo(),
                itemDtos,
                lot.getExtra());
    }

    /** The grinding phiếu has no shift: its CA column shows "T.gian chạy" (extra.runTime) instead.
     *  Display-only — the stored shift stays "NA" because it is part of the lot's natural key. */
    private static String displayShift(IpqcLot lot) {
        if ("GRIND".equals(lot.getMachine()) && lot.getExtra() != null
                && lot.getExtra().get("runTime") instanceof String runTime && !runTime.isBlank()) {
            return runTime.trim();
        }
        return lot.getShift();
    }

    private IpqcLotSummaryDto toSummary(IpqcLot lot) {
        return new IpqcLotSummaryDto(
                lot.getId(),
                lot.getMachine(),
                lot.getSku(),
                lot.getModel(),
                lot.getInspectionDate(),
                displayShift(lot),
                lot.getMachineNo(),
                lot.getOperator(),
                lot.getVerdict(),
                lot.getWarnCount());
    }

    private IpqcItemDto toItemDto(IpqcInspectionItem item) {
        // Positional: index i holds reading_index i, null where the sheet left a gap.
        List<IpqcMeasurement> rows = measRepo.findByItemIdOrderByReadingIndex(item.getId());
        List<BigDecimal> readings = new ArrayList<>();
        if (!rows.isEmpty()) {
            int size = rows.get(rows.size() - 1).getReadingIndex() + 1;
            readings.addAll(Collections.nCopies(size, null));
            for (IpqcMeasurement m : rows) readings.set(m.getReadingIndex(), m.getValue());
        }

        return new IpqcItemDto(
                item.getId(),
                item.getOrdinal(),
                item.getStt(),
                item.getName(),
                item.getItemType(),
                item.getStdText(),
                item.getTool(),
                item.getUnit(),
                item.getNominal(),
                item.getLsl(),
                item.getUsl(),
                item.getVerdict(),
                readings);
    }
}
