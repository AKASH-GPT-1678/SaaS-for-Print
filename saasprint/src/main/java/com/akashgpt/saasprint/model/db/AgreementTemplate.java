package com.akashgpt.saasprint.model.db;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "agreement_templates", indexes = @Index(columnList = "owner_id,updated_at"))
@Getter
@Setter
public class AgreementTemplate {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false)
    private int schemaVersion;

    @Column(nullable = false, columnDefinition = "text")
    private String documentJson;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;
}
