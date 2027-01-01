package com.akashgpt.saasprint;

import com.akashgpt.saasprint.model.db.User;
import com.akashgpt.saasprint.repository.AgreementAssetRepo;
import com.akashgpt.saasprint.repository.AgreementTemplateRepo;
import com.akashgpt.saasprint.repository.UserRepo;
import com.akashgpt.saasprint.service.JwtService;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:agreements;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop", "jwt.secret=test-signing-key-with-at-least-32-characters"
})
@AutoConfigureMockMvc
class AgreementTemplateTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepo users;
    @Autowired AgreementTemplateRepo templates;
    @Autowired AgreementAssetRepo assets;
    @Autowired ObjectMapper json;
    @Autowired JwtService jwt;

    private String owner;
    private String otherShop;

    @BeforeEach void setup() {
        assets.deleteAll();
        templates.deleteAll();
        users.deleteAll();
        owner = shop("agreement-owner");
        otherShop = shop("another-agreement-shop");
    }

    @Test void templatesAndImagesAreScopedToShopAndCanBeCopiedIndependently() throws Exception {
        UUID asset = UUID.randomUUID();
        byte[] png = png();
        String document = documentWithAsset(asset);
        String source = create("Original", document, asset, png);
        String copy = create("Copy of Original", document, asset, png);

        mvc.perform(get("/agreement-templates").header("Authorization", owner))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[0].document").doesNotExist());
        mvc.perform(get("/agreement-templates").header("Authorization", otherShop))
            .andExpect(status().isOk()).andExpect(content().json("[]"));
        mvc.perform(get("/agreement-templates/" + source).header("Authorization", otherShop))
            .andExpect(status().isNotFound());
        mvc.perform(get("/agreement-templates/" + source + "/assets/" + asset).header("Authorization", otherShop))
            .andExpect(status().isNotFound());
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + source)
            .file(request("Changed", blankDocument(), 0)).header("Authorization", otherShop))
            .andExpect(status().isNotFound());
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + source)
            .file(request("Changed", blankDocument(), 0)).header("Authorization", owner))
            .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1));
        mvc.perform(get("/agreement-templates/" + source + "/assets/" + asset).header("Authorization", owner))
            .andExpect(status().isNotFound());
        mvc.perform(get("/agreement-templates/" + copy + "/assets/" + asset).header("Authorization", owner))
            .andExpect(status().isOk()).andExpect(content().bytes(png)).andExpect(content().contentType("image/png"));
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + source)
            .file(request("Stale", blankDocument(), 0)).header("Authorization", owner))
            .andExpect(status().isConflict());
    }

    @Test void invalidImageOrMissingReferenceLeavesNothingSaved() throws Exception {
        UUID asset = UUID.randomUUID();
        mvc.perform(multipart("/agreement-templates").file(request("Broken", documentWithAsset(asset), null))
            .header("Authorization", owner)).andExpect(status().isBadRequest());
        mvc.perform(multipart("/agreement-templates").file(request("Broken", documentWithAsset(asset), null))
            .file(image(asset, new byte[]{1, 2, 3})).header("Authorization", owner)).andExpect(status().isBadRequest());
        assertEquals(0, templates.count());
        assertEquals(0, assets.count());
    }

    @Test void linkedTextMarksAllowFormattingRunsAndRejectReusedPlacementIdsAcrossBlocks() throws Exception {
        UUID field = UUID.randomUUID();
        String mark = "{\"type\":\"editField\",\"attrs\":{\"fieldId\":\"%s\",\"placementId\":\"%s\"}}";
        UUID firstPlacement = UUID.randomUUID();
        String firstMark = mark.formatted(field, firstPlacement);
        String secondMark = mark.formatted(field, UUID.randomUUID());
        String document = """
            {"type":"doc","attrs":{"fields":[{"id":"%s","label":"Name","type":"text","required":true}]},"content":[
              {"type":"paragraph","content":[{"type":"text","text":"Example","marks":[{"type":"bold"},%s]},
                {"type":"text","text":" Name","marks":[%s]}]},
              {"type":"pageBreak"},
              {"type":"paragraph","content":[{"type":"text","text":"Example Name","marks":[%s]}]}
            ]}
            """;
        create("Linked", document.formatted(field, firstMark, firstMark, secondMark), null, null);
        mvc.perform(multipart("/agreement-templates")
            .file(request("Invalid", document.formatted(field, firstMark, firstMark, firstMark), null))
            .header("Authorization", owner)).andExpect(status().isBadRequest());
        assertEquals(1, templates.count());
    }

    @Test void protectedEndpointsRejectMissingOrInvalidTokens() throws Exception {
        UUID id = UUID.randomUUID();
        for (String header : new String[]{null, "Bearer not-a-real-token", "Basic abc"}) {
            var auth = header == null ? new String[0] : new String[]{header};
            mvc.perform(withAuth(get("/agreement-templates"), auth)).andExpect(status().isUnauthorized());
            mvc.perform(withAuth(get("/agreement-templates/" + id), auth)).andExpect(status().isUnauthorized());
            mvc.perform(withAuth(get("/agreement-templates/" + id + "/assets/" + id), auth)).andExpect(status().isUnauthorized());
            mvc.perform(withAuth(multipart("/agreement-templates").file(request("T", blankDocument(), null)), auth))
                .andExpect(status().isUnauthorized());
            mvc.perform(withAuth(multipart(HttpMethod.PUT, "/agreement-templates/" + id).file(request("T", blankDocument(), 0)), auth))
                .andExpect(status().isUnauthorized());
        }
        assertEquals(0, templates.count());
    }

    @Test void tokenSignedForUnknownUserIsRejected() throws Exception {
        mvc.perform(get("/agreement-templates").header("Authorization", "Bearer " + jwt.generateToken("ghost-shop")))
            .andExpect(status().isUnauthorized());
    }

    @Test void blankOverlongTitleOrUnsupportedSchemaIsRejectedAndNothingSaved() throws Exception {
        for (String title : new String[]{"", "   ", "x".repeat(121)}) {
            mvc.perform(multipart("/agreement-templates").file(request(title, blankDocument(), null))
                .header("Authorization", owner)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Enter a template title up to 120 characters"));
        }
        String payload = "{\"title\":\"T\",\"schemaVersion\":2,\"document\":%s}".formatted(blankDocument());
        mvc.perform(multipart("/agreement-templates")
            .file(new MockMultipartFile("template", "t.json", "application/json", payload.getBytes(StandardCharsets.UTF_8)))
            .header("Authorization", owner)).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Unsupported agreement document version"));
        assertEquals(0, templates.count());
    }

    @Test void titleIsTrimmedAndAMaximumLengthTitleIsAccepted() throws Exception {
        String id = create("  Rent Agreement  ", blankDocument(), null, null);
        mvc.perform(get("/agreement-templates/" + id).header("Authorization", owner))
            .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Rent Agreement"))
            .andExpect(jsonPath("$.version").value(0)).andExpect(jsonPath("$.schemaVersion").value(1))
            .andExpect(jsonPath("$.assetIds.length()").value(0));
        create("x".repeat(120), blankDocument(), null, null);
        assertEquals(2, templates.count());
    }

    @Test void invalidDocumentIsRejectedWithMessageAndNothingSaved() throws Exception {
        String unknownBlock = "{\"type\":\"doc\",\"attrs\":{\"fields\":[]},\"content\":[{\"type\":\"script\"}]}";
        mvc.perform(multipart("/agreement-templates").file(request("Bad", unknownBlock, null)).header("Authorization", owner))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Invalid agreement block"));
        String orphanField = "{\"type\":\"doc\",\"attrs\":{\"fields\":[{\"id\":\"%s\",\"label\":\"Name\",\"type\":\"text\",\"required\":true}]},\"content\":[{\"type\":\"paragraph\"}]}"
            .formatted(UUID.randomUUID());
        mvc.perform(multipart("/agreement-templates").file(request("Bad", orphanField, null)).header("Authorization", owner))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Every field must have a marked location"));
        mvc.perform(multipart("/agreement-templates").header("Authorization", owner)).andExpect(status().isBadRequest());
        assertEquals(0, templates.count());
    }

    @Test void unknownTemplateReturnsNotFoundForReadAndUpdate() throws Exception {
        UUID missing = UUID.randomUUID();
        mvc.perform(get("/agreement-templates/" + missing).header("Authorization", owner)).andExpect(status().isNotFound());
        mvc.perform(get("/agreement-templates/" + missing + "/assets/" + missing).header("Authorization", owner))
            .andExpect(status().isNotFound());
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + missing)
            .file(request("T", blankDocument(), 0)).header("Authorization", owner)).andExpect(status().isNotFound());
        assertEquals(0, templates.count());
    }

    @Test void malformedTemplateIdIsAClientError() throws Exception {
        mvc.perform(get("/agreement-templates/not-a-uuid").header("Authorization", owner))
            .andExpect(status().is4xxClientError());
    }

    @Test void updateWithoutVersionOrWithStaleVersionIsConflictAndKeepsSavedTemplate() throws Exception {
        String id = create("Original", blankDocument(), null, null);
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + id)
            .file(request("No version", blankDocument(), null)).header("Authorization", owner))
            .andExpect(status().isConflict());
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + id)
            .file(request("Future", blankDocument(), 5)).header("Authorization", owner)).andExpect(status().isConflict());
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + id)
            .file(request("Second", blankDocument(), 0)).header("Authorization", owner))
            .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1)).andExpect(jsonPath("$.title").value("Second"));
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + id)
            .file(request("Stale", blankDocument(), 0)).header("Authorization", owner))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.message").exists());
        mvc.perform(get("/agreement-templates/" + id).header("Authorization", owner))
            .andExpect(jsonPath("$.title").value("Second")).andExpect(jsonPath("$.version").value(1));
    }

    @Test void failedUpdateLeavesTitleDocumentVersionAndImagesUnchanged() throws Exception {
        UUID asset = UUID.randomUUID();
        byte[] png = png();
        String id = create("Keep me", documentWithAsset(asset), asset, png);
        UUID other = UUID.randomUUID();
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + id)
            .file(request("Changed", documentWithAsset(other), 0)).file(image(other, new byte[]{9, 9}))
            .header("Authorization", owner)).andExpect(status().isBadRequest());
        mvc.perform(get("/agreement-templates/" + id).header("Authorization", owner))
            .andExpect(jsonPath("$.title").value("Keep me")).andExpect(jsonPath("$.version").value(0))
            .andExpect(jsonPath("$.assetIds[0]").value(asset.toString()));
        mvc.perform(get("/agreement-templates/" + id + "/assets/" + asset).header("Authorization", owner))
            .andExpect(status().isOk()).andExpect(content().bytes(png));
        assertEquals(1, assets.count());
    }

    @Test void updateKeepsExistingImageWithoutReuploadAndRemovesDroppedImage() throws Exception {
        UUID asset = UUID.randomUUID();
        byte[] png = png();
        String id = create("Images", documentWithAsset(asset), asset, png);
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + id)
            .file(request("Images v2", documentWithAsset(asset), 0)).header("Authorization", owner))
            .andExpect(status().isOk()).andExpect(jsonPath("$.assetIds[0]").value(asset.toString()));
        assertEquals(1, assets.count());
        mvc.perform(get("/agreement-templates/" + id + "/assets/" + asset).header("Authorization", owner))
            .andExpect(status().isOk()).andExpect(content().bytes(png));
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + id)
            .file(request("Images v3", blankDocument(), 1)).header("Authorization", owner))
            .andExpect(status().isOk()).andExpect(jsonPath("$.assetIds.length()").value(0));
        assertEquals(0, assets.count());
    }

    @Test void unexpectedOrDuplicateOrOversizedOrUnsupportedImagesAreRejected() throws Exception {
        UUID asset = UUID.randomUUID();
        byte[] png = png();
        String doc = documentWithAsset(asset);
        mvc.perform(multipart("/agreement-templates").file(request("Extra", blankDocument(), null))
            .file(image(asset, png)).header("Authorization", owner)).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Unexpected template image"));
        mvc.perform(multipart("/agreement-templates").file(request("Dup", doc, null))
            .file(image(asset, png)).file(image(asset, png)).header("Authorization", owner)).andExpect(status().isBadRequest());
        mvc.perform(multipart("/agreement-templates").file(request("Named", doc, null))
            .file(new MockMultipartFile("images", "logo.png", "image/png", png)).header("Authorization", owner))
            .andExpect(status().isBadRequest());
        mvc.perform(multipart("/agreement-templates").file(request("Big", doc, null))
            .file(image(asset, new byte[5 * 1024 * 1024 + 1])).header("Authorization", owner))
            .andExpect(status().isBadRequest());
        mvc.perform(multipart("/agreement-templates").file(request("Empty", doc, null))
            .file(image(asset, new byte[0])).header("Authorization", owner)).andExpect(status().isBadRequest());
        var gif = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2, 2, BufferedImage.TYPE_INT_RGB), "gif", gif);
        mvc.perform(multipart("/agreement-templates").file(request("Gif", doc, null))
            .file(image(asset, gif.toByteArray())).header("Authorization", owner)).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Choose a valid JPG or PNG image up to 5 MB and 20 megapixels"));
        assertEquals(0, templates.count());
        assertEquals(0, assets.count());
    }

    @Test void jpegImageIsAcceptedAndServedWithItsContentType() throws Exception {
        UUID asset = UUID.randomUUID();
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(4, 4, BufferedImage.TYPE_INT_RGB), "jpg", bytes);
        String id = create("Jpeg", documentWithAsset(asset), asset, bytes.toByteArray());
        mvc.perform(get("/agreement-templates/" + id + "/assets/" + asset).header("Authorization", owner))
            .andExpect(status().isOk()).andExpect(content().contentType("image/jpeg"))
            .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));
    }

    @Test void libraryListsOnlyOwnTemplatesNewestUpdatedFirst() throws Exception {
        String first = create("First", blankDocument(), null, null);
        String second = create("Second", blankDocument(), null, null);
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + first)
            .file(request("First edited", blankDocument(), 0)).header("Authorization", owner)).andExpect(status().isOk());
        mvc.perform(get("/agreement-templates").header("Authorization", owner))
            .andExpect(jsonPath("$.length()").value(2)).andExpect(jsonPath("$[0].id").value(first))
            .andExpect(jsonPath("$[0].title").value("First edited")).andExpect(jsonPath("$[1].id").value(second));
    }

    @Test void otherShopCannotReadOrUpdateAndFailedAttemptChangesNothing() throws Exception {
        String id = create("Private", blankDocument(), null, null);
        mvc.perform(multipart(HttpMethod.PUT, "/agreement-templates/" + id)
            .file(request("Hijacked", blankDocument(), 0)).header("Authorization", otherShop)).andExpect(status().isNotFound());
        mvc.perform(get("/agreement-templates/" + id).header("Authorization", owner))
            .andExpect(jsonPath("$.title").value("Private")).andExpect(jsonPath("$.version").value(0));
    }

    private static <T extends org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder<T>> T withAuth(T builder, String[] header) {
        return header.length == 0 ? builder : builder.header("Authorization", header[0]);
    }

    private String shop(String username) {
        var shop = new User();
        shop.setUsername(username);
        shop.setEmail(username + "@example.test");
        shop.setPassword("unused");
        users.saveAndFlush(shop);
        return "Bearer " + jwt.generateToken(username);
    }

    private String create(String title, String document, UUID asset, byte[] bytes) throws Exception {
        var request = multipart("/agreement-templates").file(request(title, document, null));
        if (asset != null) request.file(image(asset, bytes));
        var response = mvc.perform(request.header("Authorization", owner)).andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
        return json.readTree(response).path("id").asString();
    }

    private MockMultipartFile request(String title, String document, Integer version) {
        String payload = "{\"title\":\"%s\",\"schemaVersion\":1,\"version\":%s,\"document\":%s}".formatted(title, version, document);
        return new MockMultipartFile("template", "template.json", "application/json", payload.getBytes(StandardCharsets.UTF_8));
    }

    private MockMultipartFile image(UUID id, byte[] data) {
        return new MockMultipartFile("images", id.toString(), "image/png", data);
    }

    private byte[] png() throws Exception {
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2, 3, BufferedImage.TYPE_INT_RGB), "png", bytes);
        return bytes.toByteArray();
    }

    private String blankDocument() {
        return "{\"type\":\"doc\",\"attrs\":{\"fields\":[]},\"content\":[{\"type\":\"paragraph\"}]}";
    }

    private String documentWithAsset(UUID asset) {
        return """
            {"type":"doc","attrs":{"fields":[]},"content":[{"type":"fixedImage","attrs":{"assetId":"%s","width":45,"height":45}}]}
            """.formatted(asset);
    }
}
