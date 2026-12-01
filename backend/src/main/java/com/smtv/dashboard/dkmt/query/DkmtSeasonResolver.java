package com.smtv.dashboard.dkmt.query;

import com.smtv.dashboard.dkmt.entity.Season;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;

/** Resolves the current ĐKMT season from the factory-local month (Asia/Ho_Chi_Minh) so a
 *  UTC-midnight boundary can't flip the month early. COLD = months 10,11,12,1,2; else HOT. */
@Component
public class DkmtSeasonResolver {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final Clock clock;

    public DkmtSeasonResolver() { this(Clock.system(ZONE)); }

    DkmtSeasonResolver(Clock clock) { this.clock = clock; }

    public Season current() {
        int month = LocalDate.now(clock).getMonthValue();
        return (month >= 10 || month <= 2) ? Season.COLD : Season.HOT;
    }
}
