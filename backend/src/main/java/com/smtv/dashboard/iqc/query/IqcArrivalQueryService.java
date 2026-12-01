package com.smtv.dashboard.iqc.query;

import com.smtv.dashboard.iqc.api.dto.IqcArrivalDto;
import com.smtv.dashboard.iqc.entity.IqcArrival;
import com.smtv.dashboard.iqc.entity.IqcLot;
import com.smtv.dashboard.iqc.repository.IqcArrivalRepository;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/** Builds the "Danh sách lô về" list, tagging each row as linked when its id_no matches a measured lot. */
@Service
public class IqcArrivalQueryService {

    private final IqcArrivalRepository arrivalRepo;
    private final IqcLotRepository lotRepo;
    private final SupplierRepository supplierRepo;

    public IqcArrivalQueryService(IqcArrivalRepository arrivalRepo, IqcLotRepository lotRepo,
                                  SupplierRepository supplierRepo) {
        this.arrivalRepo = arrivalRepo;
        this.lotRepo = lotRepo;
        this.supplierRepo = supplierRepo;
    }

    @Transactional(readOnly = true)
    public Page<IqcArrivalDto> list(String month, Long supplierId, Long componentId,
                                    String quality, Pageable pageable) {
        Page<IqcArrival> page = arrivalRepo.search(month, supplierId, componentId, quality, pageable);

        Set<String> idNos = page.getContent().stream()
            .map(IqcArrival::getIdNo).filter(Objects::nonNull).collect(Collectors.toSet());
        // report_no -> lot PK, so a linked row deep-links by id (the /iqc/phieu/{id} route resolves
        // by PK via findById, NOT by report_no). report_no is the lot's natural key (1:1).
        Map<String, Long> lotIdByReportNo = idNos.isEmpty() ? Map.of()
            : lotRepo.findByReportNoIn(idNos).stream()
                .filter(l -> l.getReportNo() != null)
                .collect(Collectors.toMap(IqcLot::getReportNo, IqcLot::getId, (a, b) -> a));

        // Resolve supplier_id -> code so the row can be labelled by NCC code (name kept as fallback).
        Set<Long> supplierIds = page.getContent().stream()
            .map(IqcArrival::getSupplierId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, String> codeBySupplierId = supplierIds.isEmpty() ? Map.of()
            : supplierRepo.findAllById(supplierIds).stream()
                .collect(Collectors.toMap(Supplier::getId, Supplier::getCode, (a, b) -> a));

        return page.map(a -> {
            boolean linked = a.getIdNo() != null && lotIdByReportNo.containsKey(a.getIdNo());
            Integer qty = a.getQtyActual() != null ? a.getQtyActual() : a.getQtyPlan();
            String supplierCode = a.getSupplierId() != null ? codeBySupplierId.get(a.getSupplierId()) : null;
            return new IqcArrivalDto(
                a.getStt(), a.getAxNumber(), a.getActualReceiveDate(),
                a.getDrawingCode(), a.getDescription(), a.getSupplierName(), supplierCode,
                qty, a.getQuality(), a.getIdNo(), linked, linked ? lotIdByReportNo.get(a.getIdNo()) : null);
        });
    }
}
