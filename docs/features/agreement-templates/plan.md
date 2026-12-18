# Agreement Templates technical design

The Next.js workspace owns editing, field filling, and printing. The Spring API stores each shop's reusable templates and fixed images in PostgreSQL. The browser holds each print session in memory.

## Workspace routes

| Route | Screen |
| --- | --- |
| `/agreements` | Template cards and **Create Template** |
| `/agreements/new` | Blank editor or prefilled duplicate draft |
| `/agreements/[id]/edit` | Saved template editor |
| `/agreements/[id]/print` | **New Print** form and document preview |

Use `WorkspaceShell` and the existing authenticated API client. Keep the editor and document extensions under the agreement feature. Create and edit share one client-side Tiptap editor. Configure `immediatelyRender: false` for Next.js hydration. [Tiptap Next.js integration](https://tiptap.dev/docs/editor/getting-started/install/nextjs)

## Document and fields

Store a versioned Tiptap JSON document with an ordered array of field definitions in its root attributes. Each definition contains a stable ID, label, type (`text` or `image`), and required flag. The array supplies the order for both the editor and the print form. Apply field definitions and placements in the same editor transaction so undo and redo restore them together.

- **Text.** Create a custom Tiptap mark with a field ID and a unique ID for each marked passage. The mark stays attached to the selected text as surrounding content moves. A passage can span inline formatting within one paragraph or list item. For v1, Mark Mode prompts the user to split selections that cross block boundaries, and it prevents overlapping field marks. [Tiptap Mark API](https://tiptap.dev/docs/editor/extensions/custom-extensions/create-new/mark)
- **Images.** Use one node for a fixed image with an asset ID and size, and another for a fillable slot with a field ID and box dimensions. Each occurrence can have its own dimensions. The field still has one input. [Tiptap Node API](https://tiptap.dev/docs/editor/extensions/custom-extensions/create-new/node)
- **Page breaks.** Store an explicit break node between editable blocks. The editor shows a break indicator where the author placed it and the document printer starts the following content on a fresh page. [CSS page breaks](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/break-before)
- **Field management.** Removing one placement leaves its linked placements available. Removing the last placement removes that field from the form. Changing a field label or required flag applies to every placement. Keep field changes and document changes in the same undo history, and validate that all placement references still resolve before saving.

When preparing a print, walk the saved document and build a render tree. Replace each full marked range once, even when its original selection spans multiple formatting runs. Preserve the paragraph and the first selected run's inline style for the replacement. Treat clerk-provided values as plain text, with normal wrapping. An optional text field contributes an empty string. An optional image slot keeps its allocated space when blank so that the following text stays in place. Render supported nodes and marks in a read-only React component that shares the editor's document styles.

## Template persistence and API

Add an `AgreementTemplate` entity with a UUID, shop owner, title, document schema version, document JSON, last-updated timestamp, and an optimistic-lock version. The JSON contains both the content and the field definitions. Store fixed JPG and PNG images as binary assets owned by an individual template. Resolve the shop through `CurrentShop`, following the existing print jobs service pattern. Read and write queries scope the template to that shop, including asset reads.

| Method and path | Purpose |
| --- | --- |
| `GET /agreement-templates` | Return card metadata without loading full documents or image bytes |
| `GET /agreement-templates/{id}` | Load a template document, field definitions, asset references, and edit version |
| `POST /agreement-templates` | Save a new template or duplicate draft |
| `PUT /agreement-templates/{id}` | Save changes using the edit version to detect a newer save |
| `GET /agreement-templates/{id}/assets/{assetId}` | Fetch a fixed template image with the existing authentication |

Send saves as multipart requests containing template JSON and any new fixed images. Validate supported document elements, field types and references, and image content and size. Write the template and its asset changes in one transaction. A stale version returns a conflict while the editor preserves the shop's unsaved changes. **Duplicate Template** opens `/agreements/new?duplicate={id}` and loads the saved source. The duplicate creates its own asset copies when saved. During editing or preview, fetch fixed image bytes through the authenticated client and release the resulting object URLs when their views end.

## Print session and A4 output

- Keep values and uploaded customer photos in the **New Print** route's React state. Hold the selected photos as browser `File` objects and use temporary object URLs in preview. Release those URLs when a photo is replaced or the session ends.
- Render the filled agreement locally using the saved template, text values, and image URLs. Validate required inputs before printing. Let the clerk navigate between the form and preview within the same session.
- Use a read-only document view with the same typography and spacing as the editor. A print stylesheet shows only the agreement, sets `@page` to A4 with defined margins, and applies manual page breaks. Use the native browser print preview to inspect final pagination, which can change when a long value wraps. [MDN printing guide](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Media_queries/Printing)
- Open the browser print dialog from an explicit **Print** action after fonts and visible images are ready. Keep the preview available for reprinting. Use the print route's HTML and CSS flow. The existing photo-sheet and inbox helpers handle prepared PDFs and images.

## Verification

- Unit-test a marked range with mixed formatting, field order independent of position, linked placements, removal of the last placement, and blank optional values.
- Verify create, edit, reload, and duplicate in the browser, including fixed images and undoing a field change. Confirm a duplicate can change its content and images independently.
- Test required text and image fields, skipped optional fields, long text, mismatched image proportions, and clearing customer details on a fresh print. Verify filling and printing issue zero requests containing customer values or photo bytes.
- Generate an A4 PDF from the browser during an end-to-end check and inspect page size, manual page breaks, and overflow for a representative multi-page template. Check the native print dialog manually.
- Test Spring endpoints for shop isolation, invalid field or image references, stale edits, and atomic template and asset saves. Exercise the storage mapping against PostgreSQL as well as the backend test suite.
