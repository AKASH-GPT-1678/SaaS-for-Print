// @vitest-environment node
import { inflateSync } from "node:zlib";
import { PDFDocument, PDFRawStream } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
	createPhotoSheet,
	type SheetOptions,
	sheetLayout,
} from "@/lib/photo-sheet";

const options: SheetOptions = {
	copies: 8,
	photoSize: "35x45",
	paper: "4x6",
	guides: true,
};
const pixel = Uint8Array.from(
	Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aR3sAAAAASUVORK5CYII=",
		"base64",
	),
);

describe("photo sheets", () => {
	it("fits eight 35×45 mm photos on one 4×6 sheet and uses two sheets for sixteen", () => {
		expect(sheetLayout(options).sheets).toHaveLength(1);
		expect(
			sheetLayout({ ...options, copies: 16 }).sheets.map((page) => page.length),
		).toEqual([8, 8]);
		expect(
			sheetLayout({ ...options, copies: 16, paper: "a4" }).sheets,
		).toHaveLength(1);
	});
	it("keeps every photo within the paper and never silently shrinks dimensions", () => {
		for (const paper of ["a4", "4x6"] as const)
			for (const photoSize of ["35x45", "2x2"] as const) {
				const layout = sheetLayout({
					...options,
					paper,
					photoSize,
					copies: 16,
				});
				expect(layout.sheets.flat()).toHaveLength(16);
				for (const position of layout.sheets.flat()) {
					expect(position.x).toBeGreaterThanOrEqual(3);
					expect(position.y).toBeGreaterThanOrEqual(3);
					expect(position.x + layout.photo.width).toBeLessThanOrEqual(
						layout.paper.width - 3,
					);
					expect(position.y + layout.photo.height).toBeLessThanOrEqual(
						layout.paper.height - 3,
					);
				}
			}
	});
	it("exports a readable PDF at physical paper dimensions containing exactly the requested copies", async () => {
		const bytes = await createPhotoSheet(pixel, "png", {
			...options,
			copies: 16,
		});
		const pdf = await PDFDocument.load(bytes);
		expect(pdf.getPageCount()).toBe(2);
		let copies = 0;
		for (const page of pdf.getPages()) {
			expect(page.getWidth()).toBeCloseTo(432, 4);
			expect(page.getHeight()).toBeCloseTo(288, 4);
			const contents = page.node.Contents();
			if (!contents || !("asArray" in contents))
				throw new Error("No PDF page contents");
			for (const stream of contents.asArray()) {
				const raw = pdf.context.lookup(stream);
				if (!(raw instanceof PDFRawStream))
					throw new Error("Expected a PDF content stream");
				const decoded = inflateSync(raw.getContents()).toString("utf8");
				copies += (decoded.match(/\/Image[^\s]+ Do/g) || []).length;
			}
		}
		expect(copies).toBe(16);
	});
	it("rejects unreadable image bytes", async () => {
		await expect(
			createPhotoSheet(new Uint8Array([1, 2, 3]), "jpg", options),
		).rejects.toThrow();
	});
});
