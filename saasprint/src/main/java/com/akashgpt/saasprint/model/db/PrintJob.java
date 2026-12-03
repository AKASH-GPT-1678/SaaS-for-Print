package com.akashgpt.saasprint.model.db;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.Instant;
import java.util.UUID;

/** Queue metadata only. Customer documents and notes are never persisted here. */
@Entity
@Table(name = "print_jobs", indexes = @Index(name = "idx_jobs_owner_created", columnList = "owner_id,created_at"),
    uniqueConstraints = @UniqueConstraint(name = "uk_job_collection_code", columnNames = {"owner_id", "collection_code"}))
@Getter
@Setter
public class PrintJob {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;
    @Column(name = "collection_code", nullable = false, length = 24)
    private String collectionCode;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 16)
    private JobStatus status = JobStatus.NEW;
    @Column(nullable = false)
    private int fileCount;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
