package com.smtv.dashboard.ipqc.ingest.gate;

import com.smtv.dashboard.master.ipqccode.entity.IpqcCodeRegistryEntry;
import com.smtv.dashboard.master.ipqccode.repository.IpqcCodeRegistryRepository;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

/**
 * Ingest gate for the IPQC code registry ("Mã IPQC"). A result lot is processed only if its parsed
 * {@code (sku, machine)} matches an ACTIVE registry entry. The resolved entry also supplies the
 * {@code model} that overrides the Excel value. Empty when the code is blank or unregistered.
 *
 * <p>One PIN code can feed several models, told apart by the bobin drawing: the entry whose bobin
 * equals the lot's wins. An entry without a bobin is the code-wide fallback — every non-PIN entry, and
 * a PIN code not split per model. A lot whose bobin matches no entry of a split code (and with no
 * code-wide entry) is unregistered: guessing one of the models would stamp the wrong one on it.
 */
@Component
public class IpqcCodeRegistryGate {

    private final IpqcCodeRegistryRepository repo;

    public IpqcCodeRegistryGate(IpqcCodeRegistryRepository repo) {
        this.repo = repo;
    }

    /** The ACTIVE registry entry for {@code (code, machine, bobin)}, or empty when blank/unregistered. */
    public Optional<IpqcCodeRegistryEntry> resolve(String code, String machine, String bobin) {
        if (code == null || code.isBlank() || machine == null || machine.isBlank()) return Optional.empty();
        List<IpqcCodeRegistryEntry> entries = repo.findActiveByNormCodeAndMachine(code, machine);
        String key = IpqcCodeRegistryEntry.bobinKey(bobin);
        Optional<IpqcCodeRegistryEntry> exact = entries.stream()
            .filter(e -> !IpqcCodeRegistryEntry.bobinKey(e.getBobin()).isEmpty()
                && IpqcCodeRegistryEntry.bobinKey(e.getBobin()).equals(key))
            .findFirst();
        if (exact.isPresent()) return exact;
        return entries.stream().filter(e -> IpqcCodeRegistryEntry.bobinKey(e.getBobin()).isEmpty()).findFirst();
    }
}
