package com.smtv.dashboard.settings.repository;

import com.smtv.dashboard.settings.entity.AlertRecipient;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AlertRecipientRepository extends JpaRepository<AlertRecipient, Long> {

    List<AlertRecipient> findAllByOrderBySortOrderAscIdAsc();
}
