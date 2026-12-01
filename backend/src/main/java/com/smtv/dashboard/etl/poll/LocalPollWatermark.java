package com.smtv.dashboard.etl.poll;

import com.smtv.dashboard.etl.schedule.EtlProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Per-LOCAL-source incremental cursor, held in memory (not persisted) so every process restart — i.e.
 *  each working-morning reboot — forces a full sweep that reconciles any file added with a back-dated
 *  timestamp while the machine was off. Between full sweeps, {@link #thresholdOrNull} lets the poller
 *  fast-skip files not modified since the last cycle without a DB round-trip.
 *
 *  <p>A full sweep is due when the source has no mark yet (first cycle after boot) or the calendar day
 *  has rolled over (a secondary backstop for a machine left running across days). The mark is the
 *  <em>cycle-start</em> instant (captured before the walk), minus {@code skewSeconds} to tolerate a
 *  file-server clock running behind the app clock. */
@Component
public class LocalPollWatermark {

    private final Map<String, Instant> marks = new ConcurrentHashMap<>();
    private final Map<String, LocalDate> lastFullSweep = new ConcurrentHashMap<>();
    private final Clock clock;
    private final long skewSeconds;

    // @Autowired disambiguates: this class has two constructors, so Spring needs to be told which
    // one to use for injection (the package-private (props, clock) ctor is test-only).
    @Autowired
    public LocalPollWatermark(EtlProperties props) {
        this(props, Clock.systemDefaultZone());
    }

    LocalPollWatermark(EtlProperties props, Clock clock) {
        this.clock = clock;
        this.skewSeconds = props.localWatermarkSkewSeconds();
    }

    /** Current time, captured BEFORE a root's walk so a file written during the walk is caught next
     *  cycle (its mtime will exceed this cycle's recorded mark). */
    public Instant now() {
        return clock.instant();
    }

    /** The mtime threshold for a source's fast-skip, or {@code null} when a full sweep is due (first
     *  cycle after boot, or a new calendar day). A file with {@code mtime <= threshold} is unchanged
     *  since the last poll and can be skipped without a DB lookup. Keyed by SOURCE KEY, not by root:
     *  two sources sharing a folder but polled on different cadences (e.g. fast {@code iqc-meas} and
     *  slow {@code ph}, both under "22. Kiểm tra đầu vào") must each keep their own mark, else the fast
     *  poller advances a shared mark and starves the slow source. */
    public Instant thresholdOrNull(String sourceKey) {
        Instant mark = marks.get(sourceKey);
        if (mark == null || !LocalDate.now(clock).equals(lastFullSweep.get(sourceKey))) {
            return null;
        }
        return mark.minusSeconds(skewSeconds);
    }

    /** Record a successful cycle for one source: advance the mark to {@code cycleStart} and stamp today. */
    public void record(String sourceKey, Instant cycleStart) {
        marks.put(sourceKey, cycleStart);
        lastFullSweep.put(sourceKey, LocalDate.now(clock));
    }
}
