import type { JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { fieldsFor, fillDocument } from "@/components/agreements/document";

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
