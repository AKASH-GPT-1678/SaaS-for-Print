package com.akashgpt.saasprint.service;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AgreementDocumentValidatorTest {
    private final ObjectMapper json = JsonMapper.builder().build();

    private JsonNode parse(String text) { return json.readTree(text); }

    private Set<UUID> validate(String text) { return new AgreementDocumentValidator().validate(parse(text)); }

    private void rejects(String text, String message) {
        var error = assertThrows(IllegalArgumentException.class, () -> validate(text));
        assertEquals(message, error.getMessage());
    }

    private String doc(String fields, String content) {
        return "{\"type\":\"doc\",\"attrs\":{\"fields\":%s},\"content\":[%s]}".formatted(fields, content);
    }

    private String field(UUID id, String label, String type, String required) {
        return "{\"id\":\"%s\",\"label\":\"%s\",\"type\":\"%s\",\"required\":%s}".formatted(id, label, type, required);
    }

    private String mark(UUID field, UUID placement) {
        return "{\"type\":\"editField\",\"attrs\":{\"fieldId\":\"%s\",\"placementId\":\"%s\"}}".formatted(field, placement);
    }

    private String markedText(String text, String marks) {
        return "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"%s\",\"marks\":[%s]}]}".formatted(text, marks);
    }

    @Test void acceptsPlainParagraphWithNoFieldsAndNoImages() {
        assertTrue(validate(doc("[]", "{\"type\":\"paragraph\"}")).isEmpty());
    }

    @Test void returnsFixedImageAssetIds() {
        UUID asset = UUID.randomUUID();
        var found = validate(doc("[]", "{\"type\":\"fixedImage\",\"attrs\":{\"assetId\":\"%s\",\"width\":45,\"height\":45}}".formatted(asset)));
        assertEquals(Set.of(asset), found);
    }

    @Test void rejectsNullOrNonDocumentRoot() {
        assertThrows(IllegalArgumentException.class, () -> new AgreementDocumentValidator().validate(null));
        rejects("{\"type\":\"paragraph\"}", "Expected an agreement document");
    }

    @Test void rejectsDocumentOverFiveHundredTwelveKilobytes() {
        String big = "a".repeat(512 * 1024);
        rejects(doc("[]", "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"%s\"}]}".formatted(big)),
            "The template document must be under 512 KB");
    }

    @Test void rejectsEmptyDocumentContent() {
        rejects(doc("[]", ""), "An agreement block is empty");
    }

    @Test void rejectsUnknownBlockAndUnknownMark() {
        rejects(doc("[]", "{\"type\":\"script\"}"), "Invalid agreement block");
        rejects(doc("[]", "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"x\",\"marks\":[{\"type\":\"link\"}]}]}"),
            "Unsupported text formatting");
    }

    @Test void rejectsEmptyTextNodeAndNestedInlineContent() {
        rejects(doc("[]", "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"\"}]}"), "Invalid text");
        rejects(doc("[]", "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"x\",\"content\":[]}]}"),
            "Invalid inline content");
    }

    @Test void validatesAlignmentHeadingLevelAndFontSize() {
        validate(doc("[]", "{\"type\":\"paragraph\",\"attrs\":{\"textAlign\":\"justify\"}}"));
        rejects(doc("[]", "{\"type\":\"paragraph\",\"attrs\":{\"textAlign\":\"diagonal\"}}"), "Invalid text alignment");
        validate(doc("[]", "{\"type\":\"heading\",\"attrs\":{\"level\":3}}"));
        rejects(doc("[]", "{\"type\":\"heading\",\"attrs\":{\"level\":4}}"), "Invalid heading level");
        rejects(doc("[]", "{\"type\":\"heading\"}"), "Invalid heading level");
        String style = "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"x\",\"marks\":[{\"type\":\"textStyle\",\"attrs\":{\"fontSize\":\"%s\"}}]}]}";
        validate(doc("[]", style.formatted("12pt")));
        validate(doc("[]", style.formatted("39pt")));
        rejects(doc("[]", style.formatted("7pt")), "Invalid font size");
        rejects(doc("[]", style.formatted("40pt")), "Invalid font size");
        rejects(doc("[]", style.formatted("12px")), "Invalid font size");
    }

    @Test void validatesImageDimensionBounds() {
        UUID asset = UUID.randomUUID();
        String image = "{\"type\":\"fixedImage\",\"attrs\":{\"assetId\":\"%s\",\"width\":%s,\"height\":%s}}";
        validate(doc("[]", image.formatted(asset, 10, 10)));
        validate(doc("[]", image.formatted(asset, 180, 240)));
        rejects(doc("[]", image.formatted(asset, 9, 10)), "Invalid image dimensions");
        rejects(doc("[]", image.formatted(asset, 181, 10)), "Invalid image dimensions");
        rejects(doc("[]", image.formatted(asset, 10, 241)), "Invalid image dimensions");
        rejects(doc("[]", image.formatted(asset, 20.5, 20)), "Invalid image dimensions");
        rejects(doc("[]", image.formatted(asset, "\"20\"", 20)), "Invalid image dimensions");
    }

    @Test void rejectsMoreThanSixteenFixedImages() {
        var content = new StringBuilder();
        for (int i = 0; i < 17; i++) {
            if (i > 0) content.append(',');
            content.append("{\"type\":\"fixedImage\",\"attrs\":{\"assetId\":\"%s\",\"width\":20,\"height\":20}}".formatted(UUID.randomUUID()));
        }
        rejects(doc("[]", content.toString()), "A template can have up to 16 fixed images");
    }

    @Test void rejectsMalformedIdentifiers() {
        rejects(doc("[]", "{\"type\":\"fixedImage\",\"attrs\":{\"assetId\":\"not-a-uuid\",\"width\":20,\"height\":20}}"),
            "Invalid template identifier");
        String upper = UUID.randomUUID().toString().toUpperCase();
        rejects(doc("[]", "{\"type\":\"fixedImage\",\"attrs\":{\"assetId\":\"%s\",\"width\":20,\"height\":20}}".formatted(upper)),
            "Invalid template identifier");
    }

    @Test void acceptsFieldUsedByTextMarkAndImageSlot() {
        UUID text = UUID.randomUUID();
        UUID photo = UUID.randomUUID();
        String fields = "[" + field(text, "Name", "text", "true") + "," + field(photo, "Photo", "image", "false") + "]";
        String slot = "{\"type\":\"imageSlot\",\"attrs\":{\"fieldId\":\"%s\",\"width\":40,\"height\":50}}".formatted(photo);
        validate(doc(fields, markedText("Example", mark(text, UUID.randomUUID())) + "," + slot));
    }

    @Test void rejectsFieldWithoutMarkedLocation() {
        UUID text = UUID.randomUUID();
        rejects(doc("[" + field(text, "Name", "text", "true") + "]", "{\"type\":\"paragraph\"}"),
            "Every field must have a marked location");
    }

    @Test void rejectsMarkForUnknownOrWrongTypeField() {
        UUID photo = UUID.randomUUID();
        String fields = "[" + field(photo, "Photo", "image", "true") + "]";
        rejects(doc(fields, markedText("x", mark(photo, UUID.randomUUID()))),
            "A marked location refers to an unknown or mismatched field");
        rejects(doc("[]", markedText("x", mark(UUID.randomUUID(), UUID.randomUUID()))),
            "A marked location refers to an unknown or mismatched field");
        UUID text = UUID.randomUUID();
        rejects(doc("[" + field(text, "Name", "text", "true") + "]",
            "{\"type\":\"imageSlot\",\"attrs\":{\"fieldId\":\"%s\",\"width\":40,\"height\":40}}".formatted(text)),
            "A marked location refers to an unknown or mismatched field");
    }

    @Test void validatesFieldDefinitions() {
        UUID id = UUID.randomUUID();
        rejects(doc("[" + field(id, "  ", "text", "true") + "]", "{\"type\":\"paragraph\"}"), "Invalid field definition");
        rejects(doc("[" + field(id, "x".repeat(81), "text", "true") + "]", "{\"type\":\"paragraph\"}"), "Invalid field definition");
        rejects(doc("[" + field(id, "Name", "text", "\"yes\"") + "]", "{\"type\":\"paragraph\"}"), "Invalid field definition");
        rejects(doc("[" + field(id, "Name", "video", "true") + "]", "{\"type\":\"paragraph\"}"), "Invalid or duplicate field");
        rejects(doc("[" + field(id, "A", "text", "true") + "," + field(id, "B", "text", "true") + "]", "{\"type\":\"paragraph\"}"),
            "Invalid or duplicate field");
    }

    @Test void rejectsMoreThanTwoHundredFields() {
        var fields = new StringBuilder("[");
        for (int i = 0; i < 201; i++) {
            if (i > 0) fields.append(',');
            fields.append(field(UUID.randomUUID(), "F" + i, "text", "true"));
        }
        rejects(doc(fields.append(']').toString(), "{\"type\":\"paragraph\"}"), "An agreement can have up to 200 fields");
    }

    @Test void rejectsFieldsThatAreNotAnArray() {
        rejects("{\"type\":\"doc\",\"attrs\":{},\"content\":[{\"type\":\"paragraph\"}]}", "An agreement can have up to 200 fields");
    }

    @Test void rejectsOverlappingMarksAndMarksOnNonText() {
        UUID text = UUID.randomUUID();
        String fields = "[" + field(text, "Name", "text", "true") + "]";
        rejects(doc(fields, markedText("x", mark(text, UUID.randomUUID()) + "," + mark(text, UUID.randomUUID()))),
            "Edit Marks must cover text and may not overlap");
        rejects(doc(fields, "{\"type\":\"paragraph\",\"content\":[{\"type\":\"hardBreak\",\"marks\":[" + mark(text, UUID.randomUUID()) + "]}]}"),
            "Edit Marks must cover text and may not overlap");
    }

    @Test void rejectsPlacementReusedForADifferentField() {
        UUID a = UUID.randomUUID();
        UUID b = UUID.randomUUID();
        UUID placement = UUID.randomUUID();
        String fields = "[" + field(a, "A", "text", "true") + "," + field(b, "B", "text", "true") + "]";
        String content = "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"x\",\"marks\":[" + mark(a, placement)
            + "]},{\"type\":\"text\",\"text\":\"y\",\"marks\":[" + mark(b, placement) + "]}]}";
        rejects(doc(fields, content), "An Edit Mark must cover one continuous text selection");
    }

    @Test void rejectsListItemNotStartingWithParagraphAndEmptyList() {
        rejects(doc("[]", "{\"type\":\"orderedList\",\"content\":[{\"type\":\"listItem\",\"content\":[{\"type\":\"pageBreak\"}]}]}"),
            "A list item must start with a paragraph");
        rejects(doc("[]", "{\"type\":\"bulletList\"}"), "An agreement block is empty");
        validate(doc("[]", "{\"type\":\"orderedList\",\"content\":[{\"type\":\"listItem\",\"content\":[{\"type\":\"paragraph\"}]}]}"));
    }

    @Test void rejectsContentOnPageBreakAndExcessiveNesting() {
        rejects(doc("[]", "{\"type\":\"pageBreak\",\"content\":[{\"type\":\"paragraph\"}]}"), "Invalid page break");
        String nested = "{\"type\":\"paragraph\"}";
        for (int i = 0; i < 12; i++) {
            nested = "{\"type\":\"orderedList\",\"content\":[{\"type\":\"listItem\",\"content\":[{\"type\":\"paragraph\"},%s]}]}".formatted(nested);
        }
        rejects(doc("[]", nested), "Invalid agreement document structure");
    }
}
