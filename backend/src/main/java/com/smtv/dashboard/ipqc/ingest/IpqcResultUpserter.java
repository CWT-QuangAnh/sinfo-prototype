package com.smtv.dashboard.ipqc.ingest;

import com.smtv.dashboard.ipqc.entity.IpqcInspectionItem;
import com.smtv.dashboard.ipqc.entity.IpqcLot;
import com.smtv.dashboard.ipqc.entity.IpqcMeasurement;
import com.smtv.dashboard.ipqc.ingest.gate.IpqcCodeRegistryGate;
import com.smtv.dashboard.ipqc.repository.IpqcInspectionItemRepository;
import com.smtv.dashboard.ipqc.repository.IpqcLotRepository;
import com.smtv.dashboard.ipqc.repository.IpqcMeasurementRepository;
import com.smtv.dashboard.master.ipqccode.entity.IpqcCodeRegistryEntry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

/** Persists parsed result lots idempotently, keyed on (machine, sku, inspection_date, shift, machine_no, seq).
 *  Mirrors IqcUpserter/OqcUpserter: find by natural key; if the stored hash matches, skip; else update
 *  the lot in place and delete-and-reinsert its items + measurements. Filename-independent. */
@Component
public class IpqcResultUpserter {

    private static final Logger log = LoggerFactory.getLogger(IpqcResultUpserter.class);

    private static final String NA_SHIFT = "NA";

    /** Machine temporarily exempt from the "Mã IPQC" registry gate — see the upsert loop. */
    private static final String TAPE_MACHINE = "TAPE";

    private final IpqcLotRepository lotRepo;
    private final IpqcInspectionItemRepository itemRepo;
    private final IpqcMeasurementRepository measRepo;
    private final IpqcCodeRegistryGate registryGate;

    public IpqcResultUpserter(IpqcLotRepository lotRepo, IpqcInspectionItemRepository itemRepo,
                              IpqcMeasurementRepository measRepo, IpqcCodeRegistryGate registryGate) {
        this.lotRepo = lotRepo; this.itemRepo = itemRepo; this.measRepo = measRepo;
        this.registryGate = registryGate;
    }

    public record Stats(Long lotId, boolean unchanged, int inserted, String sourceRowHash) {}

    @Transactional
    public List<Stats> upsert(String machine, LocalDate date, ParsedResultFile.File file,
                              String filePath, Long runId) {
        List<Stats> out = new ArrayList<>();
        for (ParsedResultFile.Lot pl : file.lots()) {
            // sku is the NOT NULL business key. Skip a key-less lot rather than letting its INSERT roll
            // back the whole file (and retry forever). The parser already falls back to model/sheet name.
            if (pl.sku() == null || pl.sku().isBlank()) {
                log.warn("IPQC result: skipping lot with no sku (machine={} date={} shift={})",
                    machine, date, pl.shift());
                continue;
            }
            // Registry gate: only ingest lots whose (sku, machine) is an ACTIVE "Mã IPQC" entry. The
            // entry also supplies the model, overriding the Excel value when set. An empty whitelist
            // gates ALL ingest — the WARN below is how a mis-seeded registry is diagnosed.
            // TAPE is TEMPORARILY exempt: its files carry no drawing number, so the parsed sku is just the
            // model/sheet name ("sheet 1") and a code whitelist has nothing meaningful to match on. Its
            // lots ingest unregistered; a registry entry, if one exists, still supplies the model.
            // The bobin splits a PIN pin-drawing shared by several models; null on every other machine.
            String bobin = pl.bobinDrawingNo() == null || pl.bobinDrawingNo().isBlank()
                ? null : pl.bobinDrawingNo();
            Optional<IpqcCodeRegistryEntry> entry = registryGate.resolve(pl.sku(), machine, bobin);
            if (entry.isEmpty() && !TAPE_MACHINE.equals(machine)) {
                log.warn("IPQC result: skipping unregistered lot {}|{} bobin={} (date={} shift={})",
                    machine, pl.sku(), bobin, date, pl.shift());
                continue;
            }
            String regModel = entry.map(IpqcCodeRegistryEntry::getModel).orElse(null);
            String effModel = (regModel != null && !regModel.isBlank()) ? regModel : pl.model();
            String shift = pl.shift() == null || pl.shift().isBlank() ? NA_SHIFT : pl.shift();
            LocalDate lotDate = pl.inspectionDate() != null ? pl.inspectionDate() : date;
            // Máy số completes the natural key: one mã inspected on two machines in the same shift is
            // two phiếu, not one. Normalized to "" because the column is NOT NULL and part of a unique
            // index — a null would make every row distinct and stop the upsert from deduplicating.
            String machineNo = pl.machineNo() == null || pl.machineNo().isBlank()
                ? IpqcMachineNo.UNKNOWN : pl.machineNo();
            String hash = hash(machine, pl.sku(), lotDate, shift, machineNo, pl.seq(), pl, effModel);
            IpqcLot lot = lotRepo
                .findByMachineAndSkuAndInspectionDateAndShiftAndMachineNoAndBobinDrawingNoAndSeq(
                    machine, pl.sku(), lotDate, shift, machineNo, bobin, pl.seq())
                .orElse(null);
            if (lot != null && hash.equals(lot.getSourceRowHash())) {
                out.add(new Stats(lot.getId(), true, 0, hash));
                continue;
            }
            // Two DIFFERENT workbooks landing on one natural key means the same phiếu identity was
            // filed twice — nearly always a máy số copied over from another machine's workbook. The
            // second file overwrites the first, so say which files clash: this silent overwrite cost
            // 18% of the COIL phiếu before anyone noticed, and it is fixed in the workbook, not here.
            if (lot != null && lot.getSourceFilePath() != null
                    && !lot.getSourceFilePath().equals(filePath)) {
                log.warn("IPQC result: {}|{} {} ca={} máy số={} đã có từ file khác — ghi đè. "
                        + "Sửa 'Máy số' trong một trong hai file. cũ={} mới={}",
                    machine, pl.sku(), lotDate, shift,
                    machineNo.isEmpty() ? "(trống)" : machineNo, lot.getSourceFilePath(), filePath);
            }
            if (lot == null) lot = new IpqcLot();
            lot.setMachine(machine); lot.setSku(pl.sku()); lot.setModel(effModel);
            lot.setInspectionDate(lotDate); lot.setShift(shift); lot.setSeq(pl.seq());
            lot.setOperator(pl.operator()); lot.setVerdict(pl.verdict() == null ? "OK" : pl.verdict());
            int warn = (int) pl.items().stream()
                .filter(i -> "WARN".equals(i.verdict()))
                .count();
            lot.setWarnCount(warn);
            lot.setFormCode(pl.formCode()); lot.setMachineNo(machineNo);
            lot.setBobinDrawingNo(bobin); lot.setPinDrawingNo(pl.pinDrawingNo());
            lot.setExtra(pl.extra());
            lot.setSourceFilePath(filePath); lot.setSourceRowHash(hash);
            lot.setImportedAt(Instant.now()); lot.setEtlRunId(runId);
            lot = lotRepo.save(lot);

            // delete-and-reinsert children
            List<IpqcInspectionItem> existing = itemRepo.findByLotIdOrderByOrdinal(lot.getId());
            if (!existing.isEmpty()) {
                measRepo.deleteByItemIdIn(existing.stream().map(IpqcInspectionItem::getId).toList());
                itemRepo.deleteByLotId(lot.getId());
            }
            int inserted = 0;
            for (ParsedResultFile.Item pi : pl.items()) {
                IpqcInspectionItem it = new IpqcInspectionItem();
                it.setLotId(lot.getId()); it.setOrdinal(inserted + 1);
                it.setStt(pi.stt()); it.setName(pi.name()); it.setItemType(pi.itemType());
                it.setStdText(pi.stdText()); it.setUnit(pi.unit());
                it.setNominal(pi.nominal()); it.setLsl(pi.lsl()); it.setUsl(pi.usl());
                it.setVerdict(pi.verdict());
                it = itemRepo.save(it);
                int ri = 0;
                List<IpqcMeasurement> rows = new ArrayList<>();
                for (var v : pi.readings()) {
                    int idx = ri++;
                    if (v == null) continue;   // gap: keep the index, store no row
                    IpqcMeasurement m = new IpqcMeasurement();
                    m.setItemId(it.getId()); m.setReadingIndex(idx); m.setValue(v);
                    rows.add(m);
                }
                measRepo.saveAll(rows);
                inserted++;
            }
            out.add(new Stats(lot.getId(), false, inserted, hash));
        }
        return out;
    }

    private static String hash(String machine, String sku, LocalDate date, String shift, String machineNo,
                               int seq, ParsedResultFile.Lot pl, String model) {
        StringBuilder sb = new StringBuilder()
            .append(machine).append('|').append(sku).append('|').append(date).append('|').append(shift)
            .append('|').append(machineNo).append('|').append(seq)
            .append('|').append(pl.verdict()).append('|').append(model)
            // Outside the natural key, so a drawing number corrected in the workbook header would
            // otherwise hash identical and be skipped as unchanged.
            .append('|').append(pl.bobinDrawingNo()).append('|').append(pl.pinDrawingNo());
        // Only when present: lots of machines without extra keep their pre-extra hash (no mass re-ingest).
        if (pl.extra() != null) sb.append('|').append(new TreeMap<>(pl.extra()));
        for (ParsedResultFile.Item i : pl.items()) {
            sb.append('#').append(i.name()).append(':').append(i.itemType()).append(':')
              .append(i.verdict()).append(':').append(i.stdText()).append(':')
              .append(i.lsl()).append('/').append(i.usl()).append('=').append(i.readings());
        }
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(sb.toString().getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(64);
            for (byte b : d) hex.append(String.format("%02x", b));
            return hex.toString();
        } catch (Exception e) { throw new IllegalStateException("SHA-256 unavailable", e); }
    }
}
