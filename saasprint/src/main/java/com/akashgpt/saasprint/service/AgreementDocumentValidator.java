package com.akashgpt.saasprint.service;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

final class AgreementDocumentValidator {
    private static final Set<String> BLOCKS = Set.of(
        "paragraph", "heading", "orderedList", "bulletList", "pageBreak", "fixedImage", "imageSlot");
    private static final Set<String> INLINE = Set.of("text", "hardBreak");
    private static final Set<String> MARKS = Set.of("bold", "italic", "underline", "textStyle", "editField");
    private static final Set<String> ALIGNMENTS = Set.of("left", "center", "right", "justify");

    private final Map<UUID, String> fields = new HashMap<>();
    private final Set<UUID> usedFields = new HashSet<>();
    private final Set<UUID> placements = new HashSet<>();
    private final Set<UUID> assets = new HashSet<>();

    Set<UUID> validate(JsonNode root) {
        check(root != null && root.toString().getBytes(StandardCharsets.UTF_8).length <= 512 * 1024,
            "The template document must be under 512 KB");
        check("doc".equals(type(root)), "Expected an agreement document");
        var definitions = root.path("attrs").path("fields");
        check(definitions.isArray() && definitions.size() <= 200, "An agreement can have up to 200 fields");
        for (var field : definitions) {
            var id = uuid(field.path("id").asString(""));
            var label = field.path("label").asString("").strip();
            var type = field.path("type").asString("");
            check(!label.isEmpty() && label.length() <= 80 && field.path("required").isBoolean(), "Invalid field definition");
            check((type.equals("text") || type.equals("image")) && fields.putIfAbsent(id, type) == null,
                "Invalid or duplicate field");
        }
        validateNode(root, 0);
        check(usedFields.equals(fields.keySet()), "Every field must have a marked location");
        check(assets.size() <= 16, "A template can have up to 16 fixed images");
        return assets;
    }

    private void validateNode(JsonNode node, int depth) {
        check(depth <= 20 && node.isObject(), "Invalid agreement document structure");
        String type = type(node);
        JsonNode attrs = node.path("attrs");
        JsonNode children = node.path("content");
        check(children.isMissingNode() || children.isArray(), "Invalid document content");
        switch (type) {
            case "doc" -> validateChildren(children, BLOCKS, depth, true);
            case "bulletList", "orderedList" -> validateChildren(children, Set.of("listItem"), depth, true);
            case "listItem" -> {
                check("paragraph".equals(type(children.path(0))), "A list item must start with a paragraph");
                validateChildren(children, BLOCKS, depth, true);
            }
            case "paragraph", "heading" -> {
                var alignment = attrs.path("textAlign");
                check(alignment.isMissingNode() || alignment.isNull() || ALIGNMENTS.contains(alignment.asString("")),
                    "Invalid text alignment");
                if (type.equals("heading")) check(numberIn(attrs.path("level"), 1, 3), "Invalid heading level");
                validateTextBlock(children);
            }
            case "fixedImage", "imageSlot" -> {
                check(children.isEmpty() && numberIn(attrs.path("width"), 10, 180)
                    && numberIn(attrs.path("height"), 10, 240), "Invalid image dimensions");
                if (type.equals("fixedImage")) assets.add(uuid(attrs.path("assetId").asString("")));
                else useField(attrs, "image");
            }
            case "pageBreak" -> check(children.isEmpty(), "Invalid page break");
            default -> throw new IllegalArgumentException("Unsupported agreement element");
        }
    }

    private void validateChildren(JsonNode children, Set<String> allowed, int depth, boolean required) {
        check(!required || !children.isEmpty(), "An agreement block is empty");
        for (var child : children) {
            check(allowed.contains(type(child)), "Invalid agreement block");
            validateNode(child, depth + 1);
        }
    }

    private void validateTextBlock(JsonNode children) {
        UUID previousPlacement = null;
        UUID previousField = null;
        for (var child : children) {
            String type = type(child);
            check(INLINE.contains(type) && child.path("content").isMissingNode(), "Invalid inline content");
            check(!type.equals("text") || (child.path("text").isString() && !child.path("text").asString().isEmpty()), "Invalid text");
            UUID placement = null;
            UUID fieldId = null;
            var marks = child.path("marks");
            check(marks.isMissingNode() || marks.isArray(), "Invalid text formatting");
            for (var mark : marks) {
                String markType = type(mark);
                check(MARKS.contains(markType), "Unsupported text formatting");
                if (markType.equals("textStyle")) {
                    String fontSize = mark.path("attrs").path("fontSize").asString("");
                    check(fontSize.isEmpty() || fontSize.matches("(?:[89]|[1-3][0-9])pt"), "Invalid font size");
                }
                if (markType.equals("editField")) {
                    check(placement == null && type.equals("text"), "Edit Marks must cover text and may not overlap");
                    fieldId = useField(mark.path("attrs"), "text");
                    placement = uuid(mark.path("attrs").path("placementId").asString(""));
                }
            }
            if (placement != null) {
                check(placement.equals(previousPlacement) ? fieldId.equals(previousField) : placements.add(placement),
                    "An Edit Mark must cover one continuous text selection");
            }
            previousPlacement = placement;
            previousField = fieldId;
        }
    }

    private UUID useField(JsonNode attrs, String expectedType) {
        UUID id = uuid(attrs.path("fieldId").asString(""));
        check(expectedType.equals(fields.get(id)), "A marked location refers to an unknown or mismatched field");
        usedFields.add(id);
        return id;
    }

    private static String type(JsonNode node) { return node.path("type").asString(""); }

    private static boolean numberIn(JsonNode node, int min, int max) {
        return node.isIntegralNumber() && node.canConvertToInt() && node.intValue() >= min && node.intValue() <= max;
    }

    static UUID uuid(String value) {
        try {
            UUID id = UUID.fromString(value);
            if (id.toString().equals(value)) return id;
        } catch (IllegalArgumentException ignored) {
            // All invalid identifiers receive the same validation message.
        }
        throw new IllegalArgumentException("Invalid template identifier");
    }

    static void check(boolean condition, String message) {
        if (!condition) throw new IllegalArgumentException(message);
    }
}
