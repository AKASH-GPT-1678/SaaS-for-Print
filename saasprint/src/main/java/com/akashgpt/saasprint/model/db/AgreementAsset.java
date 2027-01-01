package com.akashgpt.saasprint.model.db;

import jakarta.persistence.*;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "agreement_assets", uniqueConstraints = @UniqueConstraint(columnNames = {"template_id", "asset_key"}))
@Getter
@Setter
public class AgreementAsset {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "template_id", nullable = false)
    private AgreementTemplate template;

    @Column(name = "asset_key", nullable = false)
    private UUID assetKey;

    @Column(nullable = false, length = 16)
    private String contentType;

    @Column(nullable = false)
    private int sizeBytes;

    @JdbcTypeCode(SqlTypes.VARBINARY)
    @Column(nullable = false, columnDefinition = "bytea")
    private byte[] data;
}
