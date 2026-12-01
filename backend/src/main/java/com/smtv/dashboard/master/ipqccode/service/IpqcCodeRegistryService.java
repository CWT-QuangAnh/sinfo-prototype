package com.smtv.dashboard.master.ipqccode.service;

import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.InvalidEnumValueException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.ipqccode.dto.CreateIpqcCodeRequest;
import com.smtv.dashboard.master.ipqccode.dto.IpqcCodeDto;
import com.smtv.dashboard.master.ipqccode.dto.UpdateIpqcCodeRequest;
import com.smtv.dashboard.master.ipqccode.entity.IpqcCodeRegistryEntry;
import com.smtv.dashboard.master.ipqccode.entity.IpqcCodeStatus;
import com.smtv.dashboard.master.ipqccode.repository.IpqcCodeRegistryRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

/** IPQC code registry CRUD — mirrors {@code IqcComponentRegistryService}: ACTIVE-scoped normalized-code
 *  duplicate guard scoped per machine, explicit optimistic-lock check, machine-membership validation,
 *  audit stamping. */
@Service
public class IpqcCodeRegistryService {

    /** The 7 canonical IPQC machine keys — mirrors IpqcResultPath / MachineLayout. */
    static final Set<String> MACHINES = Set.of("JAM", "COIL", "ASSY", "TAPE", "PIN", "WELD", "GRIND");

    private final IpqcCodeRegistryRepository repo;
    private final AuditService auditService;

    public IpqcCodeRegistryService(IpqcCodeRegistryRepository repo, AuditService auditService) {
        this.repo = repo;
        this.auditService = auditService;
    }

    private static String norm(String v) { return (v == null || v.isBlank()) ? null : v.trim(); }

    private static String machine(String v) {
        String m = v == null ? null : v.trim().toUpperCase();
        if (m == null || !MACHINES.contains(m)) throw new InvalidEnumValueException("machine", v);
        return m;
    }

    private static IpqcCodeDto toDto(IpqcCodeRegistryEntry e) {
        return new IpqcCodeDto(e.getId(), e.getCode(), e.getName(), e.getModel(), e.getBobin(), e.getMachine(),
            e.getStatus().name(), e.getCreatedAt(), e.getUpdatedAt(), e.getVersion());
    }

    /**
     * The (code, machine, bobin) rules an entry must meet against the code's OTHER ACTIVE entries:
     * <ul>
     *   <li>a bobin names one model, so it needs a model — otherwise the lot falls back to the noisy
     *       sheet-title model, the very thing the split exists to replace;</li>
     *   <li>no duplicate (code, machine, bobin) — two entries would leave the gate two models;</li>
     *   <li>a code is either split per bobin or code-wide, never both — a code-wide entry beside split
     *       ones is the gate's fallback, so a bobin missing from the split would silently take its
     *       model instead of being skipped as unregistered.</li>
     * </ul>
     * The last two only bind an entry that will be ACTIVE: deactivating a stray entry must stay possible.
     */
    private void checkBobinRules(String code, String machine, String bobin, String model, Long excludeId,
                                 boolean active) {
        if (bobin != null && model == null) {
            throw new BusinessException("IPQC_CODE_MODEL_REQUIRED", "error.ipqcCode.modelRequired",
                "IPQC code " + code + ": a bobin entry needs a model");
        }
        if (code == null || !active) return;
        List<IpqcCodeRegistryEntry> others = repo.findActiveByNormCodeAndMachine(code, machine).stream()
            .filter(o -> !o.getId().equals(excludeId))
            .toList();
        String key = IpqcCodeRegistryEntry.bobinKey(bobin);
        if (others.stream().anyMatch(o -> IpqcCodeRegistryEntry.bobinKey(o.getBobin()).equals(key))) {
            throw bobin == null ? new DuplicateException("code", code) : new DuplicateException("bobin", bobin);
        }
        boolean othersSplit = others.stream().anyMatch(o -> o.getBobin() != null);
        boolean othersCodeWide = others.stream().anyMatch(o -> o.getBobin() == null);
        if (bobin == null && othersSplit) {
            throw new BusinessException("IPQC_CODE_BOBIN_REQUIRED", "error.ipqcCode.bobinRequired",
                "IPQC code " + code + " is split per bobin; a code-wide entry is not allowed");
        }
        if (bobin != null && othersCodeWide) {
            throw new BusinessException("IPQC_CODE_CODE_WIDE_EXISTS", "error.ipqcCode.codeWideExists",
                "IPQC code " + code + " has a code-wide entry; give it a bobin before adding another");
        }
    }

    @Transactional(readOnly = true)
    public Page<IpqcCodeDto> list(String statusStr, String q, String machineStr, Pageable pageable) {
        IpqcCodeStatus status = Enums.parse(IpqcCodeStatus.class, statusStr, "status");
        String machine = (machineStr == null || machineStr.isBlank()) ? null : machine(machineStr);
        return repo.search(status, q, machine, pageable).map(IpqcCodeRegistryService::toDto);
    }

    @Transactional(readOnly = true)
    public IpqcCodeDto getById(Long id) {
        return repo.findById(id).map(IpqcCodeRegistryService::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("IpqcCode", id));
    }

    @Transactional
    public IpqcCodeDto create(CreateIpqcCodeRequest req, Long actorId) {
        String code = norm(req.code());
        String machine = machine(req.machine());
        String bobin = norm(req.bobin());
        checkBobinRules(code, machine, bobin, norm(req.model()), null, true);
        IpqcCodeRegistryEntry e = new IpqcCodeRegistryEntry();
        e.setCode(code);
        e.setName(norm(req.name()));
        e.setModel(norm(req.model()));
        e.setBobin(bobin);
        e.setMachine(machine);
        e.setStatus(IpqcCodeStatus.ACTIVE);
        e.setCreatedBy(actorId);
        IpqcCodeRegistryEntry saved = repo.save(e);
        auditService.record("IPQC_CODE_CREATE", actorId, null, null);
        return toDto(saved);
    }

    @Transactional
    public IpqcCodeDto update(Long id, UpdateIpqcCodeRequest req, Long actorId) {
        IpqcCodeRegistryEntry e = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("IpqcCode", id));
        if (!e.getVersion().equals(req.version())) {
            throw new ObjectOptimisticLockingFailureException(IpqcCodeRegistryEntry.class, id);
        }
        String code = norm(req.code());
        String machine = machine(req.machine());
        String bobin = norm(req.bobin());
        IpqcCodeStatus status = Enums.parse(IpqcCodeStatus.class, req.status(), "status");
        checkBobinRules(code, machine, bobin, norm(req.model()), id, status == IpqcCodeStatus.ACTIVE);
        e.setCode(code);
        e.setName(norm(req.name()));
        e.setModel(norm(req.model()));
        e.setBobin(bobin);
        e.setMachine(machine);
        e.setStatus(status);
        e.setUpdatedBy(actorId);
        IpqcCodeRegistryEntry saved = repo.saveAndFlush(e);
        auditService.record("IPQC_CODE_UPDATE", actorId, null, null);
        return toDto(saved);
    }

    /**
     * Hard-delete a code — but only when no ingested IPQC lot references it. A code with measurement lots
     * cannot be removed → {@link BusinessException} (422), mirroring the supplier/customer delete guards.
     */
    @Transactional
    public void delete(Long id, Long actorId) {
        IpqcCodeRegistryEntry e = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("IpqcCode", id));
        if (repo.isCodeReferencedByLots(e.getCode(), e.getMachine(), e.getBobin())) {
            throw new BusinessException("IPQC_CODE_IN_USE", "error.ipqcCode.inUse",
                "IPQC code " + id + " has ingested measurement lots");
        }
        repo.delete(e);
        auditService.record("IPQC_CODE_DELETE", actorId, null, null);
    }
}
