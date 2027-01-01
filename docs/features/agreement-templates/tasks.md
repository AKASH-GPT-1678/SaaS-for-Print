# Agreement Templates implementation

One Edit Mark covers a selection within one paragraph or list item. Separate passages can share a field. Start with a 15 mm A4 margin and JPG and PNG images up to 5 MiB each. Saved image assets have a combined limit of 16 MiB per template.

- [x] Verified ten A4 pages in a Chromium PDF with linked text, a photo, and manual page breaks.
- [x] Implemented shop-owned template persistence, fixed image storage, and versioned saves. Agreement API tests passed on H2 and a disposable PostgreSQL 18 instance.
- [x] Built the template library and shared create, edit, and duplicate editor. The browser test saves and reopens linked fields and a fixed image, then duplicates the saved template.
- [x] Built the New Print form, session-only values, preview, and browser print action. The browser test verifies the print action, optional image handling, and a clean session after starting over.
- [x] Verified the production frontend build, frontend unit tests, and backend suite.

Physical printer output remains to be checked on a shop printer.
