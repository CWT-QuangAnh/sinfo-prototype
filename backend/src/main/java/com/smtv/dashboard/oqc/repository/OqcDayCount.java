package com.smtv.dashboard.oqc.repository;

import java.time.LocalDate;

/** Per-day aggregate row: a date and how many plan rows / measured lots fall on it. */
public interface OqcDayCount {
    LocalDate getDay();
    long getCount();
}
