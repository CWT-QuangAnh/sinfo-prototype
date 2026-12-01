package com.smtv.dashboard.ph.repository;

import com.smtv.dashboard.ph.entity.PhReadingHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface PhReadingHistoryRepository extends JpaRepository<PhReadingHistory, Long> {
    Optional<PhReadingHistory> findByReadAt(Instant readAt);

    /** Readings in [from, to). Caller converts an Asia/Ho_Chi_Minh day to UTC Instants. */
    List<PhReadingHistory> findByReadAtBetweenOrderByReadAtAsc(Instant from, Instant to);
}
