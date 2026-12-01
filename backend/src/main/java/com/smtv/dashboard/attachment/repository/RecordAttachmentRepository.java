package com.smtv.dashboard.attachment.repository;

import com.smtv.dashboard.attachment.entity.OwnerType;
import com.smtv.dashboard.attachment.entity.RecordAttachment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface RecordAttachmentRepository extends JpaRepository<RecordAttachment, Long> {

    List<RecordAttachment> findByOwnerTypeAndOwnerIdOrderByUploadedAtAsc(OwnerType ownerType, Long ownerId);

    Optional<RecordAttachment> findByIdAndOwnerTypeAndOwnerId(Long id, OwnerType ownerType, Long ownerId);

    long countByOwnerTypeAndOwnerIdIn(OwnerType ownerType, Collection<Long> ownerIds);
}
