package com.smtv.dashboard.claim.query;

import com.smtv.dashboard.claim.api.dto.ComplaintRowDto;
import com.smtv.dashboard.claim.entity.CustomerComplaint;
import com.smtv.dashboard.claim.repository.ClaimRepository;
import com.smtv.dashboard.master.customer.entity.Customer;
import com.smtv.dashboard.master.customer.repository.CustomerRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class ClaimQueryService {

    private final ClaimRepository repo;
    private final CustomerRepository customerRepo;

    public ClaimQueryService(ClaimRepository repo, CustomerRepository customerRepo) {
        this.repo = repo;
        this.customerRepo = customerRepo;
    }

    @Transactional(readOnly = true)
    public Page<ComplaintRowDto> list(Pageable pageable) {
        Page<CustomerComplaint> page = repo.pageAll(pageable);
        // Resolve customer_id → code for just this page's customers (one query, no N+1) so the row
        // carries the master code — the screens filter customers by code, like OQC.
        Set<Long> ids = page.getContent().stream()
            .map(CustomerComplaint::getCustomerId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, String> codeById = ids.isEmpty() ? Map.of()
            : customerRepo.findAllById(ids).stream()
                .collect(Collectors.toMap(Customer::getId, Customer::getCode, (a, b) -> a));
        return page.map(c -> toRow(c, codeById));
    }

    private static ComplaintRowDto toRow(CustomerComplaint c, Map<Long, String> codeById) {
        String customerCode = c.getCustomerId() == null ? null : codeById.get(c.getCustomerId());
        return new ComplaintRowDto(c.getId(), c.getStt(), c.getProductCode(), c.getCustomerPartCode(),
            c.getDefectName(), c.getCustomerName(), customerCode, c.getOccurredDate(), c.getLotNo(),
            c.getDefectRateText(), c.getDefectRateNum(), c.getDefectRateDen(),
            c.getCategory(), c.getOccurrenceCount(), c.getTotalMonth(), c.getTotalYear());
    }
}
