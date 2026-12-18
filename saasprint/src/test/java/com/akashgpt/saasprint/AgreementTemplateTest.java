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
