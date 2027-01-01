package com.akashgpt.saasprint.service;

import static com.akashgpt.saasprint.service.AgreementDocumentValidator.check;
import static com.akashgpt.saasprint.service.AgreementDocumentValidator.uuid;

import com.akashgpt.saasprint.exception.ResourceNotFoundException;
import com.akashgpt.saasprint.model.db.AgreementAsset;
import com.akashgpt.saasprint.model.db.AgreementTemplate;
import com.akashgpt.saasprint.repository.AgreementAssetRepo;
import com.akashgpt.saasprint.repository.AgreementTemplateRepo;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class AgreementTemplateService {
    private static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    private static final int MAX_ASSET_BYTES = 16 * 1024 * 1024;
    private static final int SCHEMA_VERSION = 1;

    public record SaveRequest(String title, int schemaVersion, Long version, JsonNode document) {}
    public record Summary(UUID id, String title, Instant updatedAt) {}
    public record Detail(UUID id, String title, Instant updatedAt, long version, int schemaVersion,
                         JsonNode document, Set<UUID> assetIds) {}
    public record Image(String contentType, byte[] bytes) {}

    private final AgreementTemplateRepo templates;
    private final AgreementAssetRepo assets;
    private final CurrentShop shop;
    private final ObjectMapper json;

    public AgreementTemplateService(AgreementTemplateRepo templates, AgreementAssetRepo assets,
                                    CurrentShop shop, ObjectMapper json) {
        this.templates = templates;
        this.assets = assets;
        this.shop = shop;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public List<Summary> list() {
        return templates.findByOwner_IdOrderByUpdatedAtDesc(shop.get().getId()).stream()
            .map(template -> new Summary(template.getId(), template.getTitle(), template.getUpdatedAt())).toList();
    }

    @Transactional(readOnly = true)
    public Detail get(UUID id) {
        var template = ownedTemplate(id, shop.get().getId());
        return detail(template, json.readTree(template.getDocumentJson()), existingAssets(id).keySet());
    }

    @Transactional(readOnly = true)
    public Image image(UUID templateId, UUID assetKey) {
        var asset = assets.findByTemplate_IdAndAssetKeyAndTemplate_Owner_Id(templateId, assetKey, shop.get().getId())
            .orElseThrow(() -> new ResourceNotFoundException("Template image not found"));
        return new Image(asset.getContentType(), asset.getData());
    }

    @Transactional
    public Detail save(UUID id, SaveRequest request, List<MultipartFile> uploads) {
        var owner = shop.get();
        var template = id == null ? new AgreementTemplate() : ownedTemplate(id, owner.getId());
        if (id != null && (request.version() == null || request.version() != template.getVersion())) throw conflict();
        String title = request.title() == null ? "" : request.title().strip();
        check(!title.isEmpty() && title.length() <= 120, "Enter a template title up to 120 characters");
        check(request.schemaVersion() == SCHEMA_VERSION, "Unsupported agreement document version");
        Set<UUID> references = new AgreementDocumentValidator().validate(request.document());
        var existing = id == null ? Map.<UUID, AgreementAssetRepo.AssetInfo>of() : existingAssets(id);
        var files = validateUploads(uploads, references, existing);

        template.setOwner(owner);
        template.setTitle(title);
        template.setDocumentJson(request.document().toString());
        template.setSchemaVersion(SCHEMA_VERSION);
        template.setUpdatedAt(Instant.now());
        try {
            templates.saveAndFlush(template);
        } catch (OptimisticLockingFailureException exception) {
            throw conflict();
        }

        for (var entry : files.entrySet()) {
            var asset = new AgreementAsset();
            asset.setTemplate(template);
            asset.setAssetKey(entry.getKey());
            asset.setContentType(entry.getValue().contentType());
            asset.setSizeBytes(entry.getValue().bytes().length);
            asset.setData(entry.getValue().bytes());
            assets.save(asset);
        }
        assets.deleteAllByIdInBatch(existing.values().stream()
            .filter(asset -> !references.contains(asset.getAssetKey())).map(AgreementAssetRepo.AssetInfo::getId).toList());
        return detail(template, request.document(), references);
    }

    private Map<UUID, Image> validateUploads(List<MultipartFile> uploads, Set<UUID> references,
                                             Map<UUID, AgreementAssetRepo.AssetInfo> existing) {
        Map<UUID, Image> files = new HashMap<>();
        long total = existing.values().stream().filter(asset -> references.contains(asset.getAssetKey()))
            .mapToLong(AgreementAssetRepo.AssetInfo::getSizeBytes).sum();
        for (var upload : uploads) {
            String fileName = upload.getOriginalFilename();
            UUID key = uuid(fileName == null ? "" : fileName);
            check(references.contains(key) && !existing.containsKey(key) && !files.containsKey(key), "Unexpected template image");
            total += upload.getSize();
            check(total <= MAX_ASSET_BYTES, "Fixed images must total 16 MB or less per template");
            files.put(key, readImage(upload));
        }
        check(references.stream().allMatch(key -> existing.containsKey(key) || files.containsKey(key)), "A template image is missing");
        return files;
    }

    private Image readImage(MultipartFile upload) {
        String message = "Choose a valid JPG or PNG image up to 5 MB and 20 megapixels";
        check(!upload.isEmpty() && upload.getSize() <= MAX_IMAGE_BYTES, message);
        try {
            byte[] bytes = upload.getBytes();
            try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
                var readers = ImageIO.getImageReaders(stream);
                check(readers.hasNext(), message);
                var reader = readers.next();
                try {
                    String contentType = switch (reader.getFormatName().toLowerCase(java.util.Locale.ROOT)) {
                        case "jpeg" -> "image/jpeg";
                        case "png" -> "image/png";
                        default -> throw new IllegalArgumentException(message);
                    };
                    reader.setInput(stream, true, true);
                    check((long) reader.getWidth(0) * reader.getHeight(0) <= 20_000_000, message);
                    check(reader.read(0) != null, message);
                    return new Image(contentType, bytes);
                } finally {
                    reader.dispose();
                }
            }
        } catch (IOException exception) {
            throw new IllegalArgumentException(message, exception);
        }
    }

    private AgreementTemplate ownedTemplate(UUID id, UUID ownerId) {
        return templates.findByIdAndOwner_Id(id, ownerId)
            .orElseThrow(() -> new ResourceNotFoundException("Agreement template not found"));
    }

    private Map<UUID, AgreementAssetRepo.AssetInfo> existingAssets(UUID id) {
        Map<UUID, AgreementAssetRepo.AssetInfo> existing = new HashMap<>();
        assets.findByTemplate_Id(id).forEach(asset -> existing.put(asset.getAssetKey(), asset));
        return existing;
    }

    private Detail detail(AgreementTemplate template, JsonNode document, Set<UUID> assetIds) {
        return new Detail(template.getId(), template.getTitle(), template.getUpdatedAt(), template.getVersion(),
            template.getSchemaVersion(), document, assetIds);
    }

    private ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "This template has a newer save. Open it in another tab to review the latest version.");
    }
}
