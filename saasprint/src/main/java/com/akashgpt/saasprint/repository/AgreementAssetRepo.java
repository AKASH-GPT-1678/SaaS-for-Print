package com.akashgpt.saasprint.repository;

import com.akashgpt.saasprint.model.db.AgreementAsset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AgreementAssetRepo extends JpaRepository<AgreementAsset, UUID> {
    interface AssetInfo {
        UUID getId();
        UUID getAssetKey();
        int getSizeBytes();
    }

    List<AssetInfo> findByTemplate_Id(UUID templateId);
    Optional<AgreementAsset> findByTemplate_IdAndAssetKeyAndTemplate_Owner_Id(UUID templateId, UUID assetKey, UUID ownerId);
}
