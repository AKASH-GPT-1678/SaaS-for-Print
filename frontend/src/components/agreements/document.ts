import type { JSONContent } from "@tiptap/core";

export type Field = {
	id: string;
	label: string;
	type: "text" | "image";
	required: boolean;
};

export type TemplateSummary = {
	id: string;
	title: string;
	updatedAt: string;
};

export type Template = TemplateSummary & {
	version: number;
	schemaVersion: 1;
	document: JSONContent;
	assetIds: string[];
};

export type PrintValues = Record<string, string | undefined>;
export const imageTypes = ["image/jpeg", "image/png"];
export const maxImageBytes = 5 * 1024 * 1024;

export const blankDocument: JSONContent = {
	type: "doc",
	attrs: { fields: [] },
	content: [{ type: "paragraph" }],
};

export function fieldsFor(document: JSONContent): Field[] {
	return document.attrs?.fields ?? [];
}

export function assetIdsFor(document: JSONContent): Set<string> {
	const ids = new Set<string>();
	function visit(node: JSONContent) {
		if (node.type === "fixedImage" && node.attrs?.assetId) {
			ids.add(node.attrs.assetId);
		}
		node.content?.forEach(visit);
	}
	visit(document);
	return ids;
}

export function fillDocument(
	document: JSONContent,
	values: PrintValues,
): JSONContent {
	function fill(node: JSONContent): JSONContent {
		let previousPlacement: string | undefined;
		const content = node.content?.flatMap((child) => {
			const placement = child.marks?.find((mark) => mark.type === "editField");
			const alreadyFilled =
				placement && placement.attrs?.placementId === previousPlacement;
			previousPlacement = placement?.attrs?.placementId;
			if (!placement) return [fill(child)];
			const text = values[placement.attrs?.fieldId] ?? "";
			if (alreadyFilled || !text) return [];
			return [
				{
					...child,
					text,
					marks: child.marks?.filter((mark) => mark.type !== "editField"),
				},
			];
		});
		return content ? { ...node, content } : node;
	}
	return fill(document);
}

export async function validateImage(file: File): Promise<void> {
	if (
		!imageTypes.includes(file.type) ||
		!file.size ||
		file.size > maxImageBytes
	) {
		throw new Error("Choose a JPG or PNG image up to 5 MB.");
	}
	const url = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();
		if (image.naturalWidth * image.naturalHeight > 20_000_000) {
			throw new Error("Choose an image up to 20 megapixels.");
		}
	} finally {
		URL.revokeObjectURL(url);
	}
}
