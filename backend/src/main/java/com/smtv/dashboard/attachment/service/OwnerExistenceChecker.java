package com.smtv.dashboard.attachment.service;

import com.smtv.dashboard.attachment.entity.OwnerType;
import com.smtv.dashboard.btcl.repository.BtclIncidentRepository;
import com.smtv.dashboard.claim.repository.ClaimRepository;
import com.smtv.dashboard.ipqc.repository.IpqcLotRepository;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.oqc.repository.OqcLotRepository;
import org.springframework.stereotype.Component;

/** Confirms the owning record exists before an attachment is accepted. Keeps the polymorphic
 *  owner_id honest despite there being no DB-level foreign key. */
@Component
public class OwnerExistenceChecker {

    private final ClaimRepository claimRepo;
    private final BtclIncidentRepository btclRepo;
    private final IqcLotRepository iqcLotRepo;
    private final OqcLotRepository oqcLotRepo;
    private final IpqcLotRepository ipqcLotRepo;

    public OwnerExistenceChecker(ClaimRepository claimRepo, BtclIncidentRepository btclRepo,
                                 IqcLotRepository iqcLotRepo, OqcLotRepository oqcLotRepo,
                                 IpqcLotRepository ipqcLotRepo) {
        this.claimRepo = claimRepo;
        this.btclRepo = btclRepo;
        this.iqcLotRepo = iqcLotRepo;
        this.oqcLotRepo = oqcLotRepo;
        this.ipqcLotRepo = ipqcLotRepo;
    }

    public boolean exists(OwnerType ownerType, Long ownerId) {
        return switch (ownerType) {
            case CLAIM -> claimRepo.existsById(ownerId);
            case BTCL -> btclRepo.existsById(ownerId);
            case IQC -> iqcLotRepo.existsById(ownerId);
            case OQC -> oqcLotRepo.existsById(ownerId);
            case IPQC -> ipqcLotRepo.existsById(ownerId);
        };
    }
}
