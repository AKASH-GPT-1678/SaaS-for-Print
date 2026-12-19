import type { JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	assetIdsFor,
	fieldsFor,
	fillDocument,
	maxImageBytes,
	validateImage,
} from "@/components/agreements/document";

describe("agreement field rendering", () => {
	it("replaces one marked passage once across formatting runs and fills linked passages", () => {
		const first = {
			type: "editField",
			attrs: { fieldId: "name", placementId: "first" },
		};
		const second = {
			type: "editField",
			attrs: { fieldId: "name", placementId: "second" },
		};
		const doc: JSONContent = {
			type: "doc",
			attrs: {
				fields: [{ id: "name", label: "Name", type: "text", required: true }],
			},
			content: [
				{
					type: "paragraph",
					content: [
						{ type: "text", text: "Sample", marks: [{ type: "bold" }, first] },
						{ type: "text", text: " text", marks: [first] },
						{ type: "text", text: " and " },
						{ type: "text", text: "sample again", marks: [second] },
					],
				},
			],
		};
		const printed = fillDocument(doc, { name: "Customer" });
		expect(printed.content?.[0].content).toEqual([
			{ type: "text", text: "Customer", marks: [{ type: "bold" }] },
			{ type: "text", text: " and " },
			{ type: "text", text: "Customer", marks: [] },
		]);
		expect(fieldsFor(doc)).toHaveLength(1);
		expect(doc.content?.[0].content?.[0].text).toBe("Sample");
	});

	it("blanks omitted text while retaining the surrounding copy and image slot dimensions", () => {
		const slot = {
			type: "imageSlot",
			attrs: { fieldId: "photo", width: 35, height: 45 },
		};
		const doc: JSONContent = {
			type: "doc",
			content: [
				{
					type: "paragraph",
					content: [
						{ type: "text", text: "Notes: " },
						{
							type: "text",
							text: "Sample",
							marks: [
								{
									type: "editField",
									attrs: { fieldId: "optional", placementId: "first" },
								},
							],
						},
					],
				},
				slot,
			],
		};
		const printed = fillDocument(doc, {});
		expect(printed.content?.[0].content).toEqual([
			{ type: "text", text: "Notes: " },
		]);
		expect(printed.content?.[1]).toEqual(slot);
	});
});

describe("agreement document helpers", () => {
	it("returns no fields for a document without a field list", () => {
		expect(fieldsFor({ type: "doc" })).toEqual([]);
	});

	it("collects each fixed image once, including nested ones", () => {
		const doc: JSONContent = {
			type: "doc",
			content: [
				{ type: "fixedImage", attrs: { assetId: "logo" } },
				{
					type: "bulletList",
					content: [{ type: "fixedImage", attrs: { assetId: "stamp" } }],
				},
				{ type: "fixedImage", attrs: { assetId: "logo" } },
				{ type: "imageSlot", attrs: { fieldId: "photo" } },
			],
		};
		expect([...assetIdsFor(doc)].sort()).toEqual(["logo", "stamp"]);
	});

	it("leaves a marked passage blank when its field is an empty string", () => {
		const doc: JSONContent = {
			type: "doc",
			content: [
				{
					type: "paragraph",
					content: [
						{
							type: "text",
							text: "Sample",
							marks: [
								{
									type: "editField",
									attrs: { fieldId: "name", placementId: "p" },
								},
							],
						},
					],
				},
			],
		};
		expect(fillDocument(doc, { name: "" }).content?.[0].content).toEqual([]);
	});
});

describe("image validation", () => {
	function file(type: string, size: number) {
		return new File([new Uint8Array(size)], "photo", { type });
	}

	it("rejects unsupported types, empty files and files over 5 MB", async () => {
		const message = "Choose a JPG or PNG image up to 5 MB.";
		await expect(validateImage(file("image/gif", 10))).rejects.toThrow(message);
		await expect(validateImage(file("image/png", 0))).rejects.toThrow(message);
		await expect(
			validateImage(file("image/png", maxImageBytes + 1)),
		).rejects.toThrow(message);
	});

	describe("decoded dimensions", () => {
		afterEach(() => {
			vi.unstubAllGlobals();
		});

		function stubImage(width: number, height: number) {
			vi.stubGlobal(
				"Image",
				class {
					src = "";
					naturalWidth = width;
					naturalHeight = height;
					decode = async () => undefined;
				},
			);
			URL.createObjectURL = vi.fn().mockReturnValue("blob:fake");
			URL.revokeObjectURL = vi.fn();
		}

		it("accepts a normal image and releases its object URL", async () => {
			stubImage(600, 400);
			await expect(validateImage(file("image/png", 10))).resolves.toBe(
				undefined,
			);
			expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fake");
		});

		it("rejects an image over 20 megapixels and still releases the URL", async () => {
			stubImage(5000, 4001);
			await expect(validateImage(file("image/jpeg", 10))).rejects.toThrow(
				"Choose an image up to 20 megapixels.",
			);
			expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fake");
		});
	});
});
