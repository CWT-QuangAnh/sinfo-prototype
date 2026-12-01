package com.smtv.dashboard.iqc.repository;

import java.time.LocalDate;

/** Per-day aggregate row: a date and how many arrival lines / measured lots fall on it. */
public interface IqcDayCount {
    LocalDate getDay();
    long getCount();
}
