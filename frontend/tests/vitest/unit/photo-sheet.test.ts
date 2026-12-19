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

	it("rejects unsupported copy counts and unknown paper or photo sizes", () => {
		expect(() =>
			sheetLayout({ ...options, copies: 12 as unknown as 8 }),
		).toThrow("Choose a supported sheet layout");
		expect(() =>
			sheetLayout({ ...options, paper: "legal" as unknown as "a4" }),
		).toThrow("Choose a supported sheet layout");
		expect(() =>
			sheetLayout({ ...options, photoSize: "5x7" as unknown as "2x2" }),
		).toThrow("Choose a supported sheet layout");
	});
	it("centres a single sheet's photos and gives every photo a unique id", () => {
		const { sheets, paper, photo } = sheetLayout(options);
		const positions = sheets[0];
		const left = Math.min(...positions.map((p) => p.x));
		const right = Math.max(...positions.map((p) => p.x + photo.width));
		const top = Math.min(...positions.map((p) => p.y));
		const bottom = Math.max(...positions.map((p) => p.y + photo.height));
		expect(left).toBeCloseTo(paper.width - right, 6);
		expect(top).toBeCloseTo(paper.height - bottom, 6);
		const all = sheetLayout({ ...options, copies: 16 }).sheets.flat();
		expect(new Set(all.map((p) => p.id)).size).toBe(16);
	});
	it("never overlaps two photos on the same sheet", () => {
		for (const paper of ["a4", "4x6"] as const)
			for (const photoSize of ["35x45", "2x2"] as const) {
				const { sheets, photo } = sheetLayout({
					...options,
					paper,
					photoSize,
					copies: 16,
				});
				for (const positions of sheets)
					for (const [i, a] of positions.entries())
						for (const b of positions.slice(i + 1))
							expect(
								a.x + photo.width <= b.x + 1e-9 ||
									b.x + photo.width <= a.x + 1e-9 ||
									a.y + photo.height <= b.y + 1e-9 ||
									b.y + photo.height <= a.y + 1e-9,
							).toBe(true);
			}
	});
	it("draws cutting guides only when requested", async () => {
		const withGuides = await pdfContent(
			await createPhotoSheet(pixel, "png", options),
		);
		const withoutGuides = await pdfContent(
			await createPhotoSheet(pixel, "png", { ...options, guides: false }),
		);
		expect(withGuides.match(/ l\n/g)).toHaveLength(8 * 4 * 2);
		expect(withoutGuides.match(/ l\n/g)).toBeNull();
	});
	it("keeps the photo's proportions inside the photo box instead of stretching it", async () => {
		const content = await pdfContent(
			await createPhotoSheet(pixel, "png", options),
		);
		const match = content.match(
			/(\d+\.\d+) 0 0 (\d+\.\d+) 0 0 cm\s+1 0 0 1 0 0 cm\s+\/\S+ Do/,
		);
		if (!match) throw new Error("No drawn image found");
		// A square photo in a 35x45 mm box is 35x35 mm, not stretched to 45 mm high.
		expect(Number(match[1])).toBeCloseTo((35 * 72) / 25.4, 1);
		expect(Number(match[2])).toBeCloseTo((35 * 72) / 25.4, 1);
	});
	it("sets a readable document title", async () => {
		const pdf = await PDFDocument.load(
			await createPhotoSheet(pixel, "png", options),
		);
		expect(pdf.getTitle()).toBe("Printar photo sheet");
	});
	it("rejects an unsupported layout before reading the photo", async () => {
		await expect(
			createPhotoSheet(pixel, "png", {
				...options,
				copies: 3 as unknown as 8,
			}),
		).rejects.toThrow("Choose a supported sheet layout");
	});
});

async function pdfContent(bytes: Uint8Array) {
	const pdf = await PDFDocument.load(bytes);
	let text = "";
	for (const page of pdf.getPages()) {
		const contents = page.node.Contents();
		if (!contents || !("asArray" in contents))
			throw new Error("No PDF page contents");
		for (const stream of contents.asArray()) {
			const raw = pdf.context.lookup(stream);
			if (!(raw instanceof PDFRawStream))
				throw new Error("Expected a PDF content stream");
			text += inflateSync(raw.getContents()).toString("utf8");
		}
	}
	return text;
}
