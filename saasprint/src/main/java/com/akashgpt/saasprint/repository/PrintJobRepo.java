package com.akashgpt.saasprint.repository;

import com.akashgpt.saasprint.model.db.PrintJob;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface PrintJobRepo extends JpaRepository<PrintJob, UUID> {
    List<PrintJob> findTop100ByOwner_IdOrderByCreatedAtDesc(UUID ownerId);
    Optional<PrintJob> findByIdAndOwner_Id(UUID id, UUID ownerId);
}
