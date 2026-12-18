package com.akashgpt.saasprint.repository;

import com.akashgpt.saasprint.model.db.AgreementTemplate;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AgreementTemplateRepo extends JpaRepository<AgreementTemplate, UUID> {
    interface Summary {
        UUID getId();
        String getTitle();
        Instant getUpdatedAt();
    }

    List<Summary> findByOwner_IdOrderByUpdatedAtDesc(UUID ownerId);
    Optional<AgreementTemplate> findByIdAndOwner_Id(UUID id, UUID ownerId);
}
