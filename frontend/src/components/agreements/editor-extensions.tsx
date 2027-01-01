import { Extension, Mark, Node } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import TextAlign from "@tiptap/extension-text-align";
import { FontSize, TextStyle } from "@tiptap/extension-text-style";
import {
	Fragment,
	type Node as ProseMirrorNode,
	Slice,
} from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import {
	type NodeViewProps,
	NodeViewWrapper,
	ReactNodeViewRenderer,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { createContext, useContext } from "react";
import styles from "./agreement.module.css";
import type { Field, PrintValues } from "./document";

export const AgreementImages = createContext<{
	urls: PrintValues;
	fields: Field[];
}>({ urls: {}, fields: [] });

const AgreementRoot = Document.extend({
	addAttributes() {
		return { fields: { default: [] } };
	},
});

export const fontSizes = [8, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36];

const AgreementFontSize = FontSize.extend({
	addGlobalAttributes() {
		return [
			{
				types: ["textStyle"],
				attributes: {
					fontSize: {
						default: null,
						parseHTML: (element: HTMLElement) => {
							const match = /^(\d+(?:\.\d+)?)(pt|px)$/.exec(
								element.style.fontSize,
							);
							if (!match) return null;
							const points = Number(match[1]) * (match[2] === "px" ? 0.75 : 1);
							return `${fontSizes.reduce((closest, size) => (Math.abs(size - points) < Math.abs(closest - points) ? size : closest))}pt`;
						},
						renderHTML: (attributes: { fontSize?: string }) =>
							attributes.fontSize
								? { style: `font-size: ${attributes.fontSize}` }
								: {},
					},
				},
			},
		];
	},
});

const EditField = Mark.create({
	name: "editField",
	inclusive: false,
	addAttributes() {
		return { fieldId: { default: null }, placementId: { default: null } };
	},
	renderHTML() {
		return ["span", { "data-edit-field": "true" }, 0];
	},
});

const PageBreak = Node.create({
	name: "pageBreak",
	group: "block",
	atom: true,
	parseHTML() {
		return [{ tag: "div[data-page-break]" }];
	},
	renderHTML() {
		return [
			"div",
			{ "data-page-break": "true", contenteditable: "false" },
			["span", { "data-page-break-label": "true" }, "Page break"],
		];
	},
});

function ImageNodeView({
	node,
	selected,
	updateAttributes,
	deleteNode,
}: NodeViewProps) {
	const { urls, fields } = useContext(AgreementImages);
	const slot = node.type.name === "imageSlot";
	const url = slot ? undefined : urls[node.attrs.assetId];
	const label = slot
		? (fields.find((field) => field.id === node.attrs.fieldId)?.label ??
			"Image field")
		: "Template image";
	return (
		<NodeViewWrapper contentEditable={false} className="my-3">
			<div
				className={`${styles.imageBox} ${slot ? "grid place-items-center rounded border border-dashed border-[#769487] bg-[#edf4ee] text-center font-sans text-xs text-[#315e4d]" : ""} ${selected ? "outline-2 outline-offset-2 outline-[#477c70]" : ""}`}
				style={{
					width: `${node.attrs.width}mm`,
					height: `${node.attrs.height}mm`,
				}}
			>
				{url ? (
					// biome-ignore lint/performance/noImgElement: Images are local blobs with authenticated reads.
					<img src={url} alt={label} />
				) : (
					label
				)}
			</div>
			{selected && (
				<div className="flex flex-wrap items-center gap-3 font-sans text-xs">
					<label>
						Width{" "}
						<input
							aria-label="Image width in millimeters"
							type="number"
							key={`w-${node.attrs.width}`}
							defaultValue={node.attrs.width}
							min={10}
							max={180}
							onBlur={(event) =>
								updateDimension(event.currentTarget.value, "width", 180)
							}
							className="w-16 rounded border px-1"
						/>{" "}
						mm
					</label>
					<label>
						Height{" "}
						<input
							aria-label="Image height in millimeters"
							type="number"
							key={`h-${node.attrs.height}`}
							defaultValue={node.attrs.height}
							min={10}
							max={240}
							onBlur={(event) =>
								updateDimension(event.currentTarget.value, "height", 240)
							}
							className="w-16 rounded border px-1"
						/>{" "}
						mm
					</label>
					<button type="button" className="underline" onClick={deleteNode}>
						Remove image
					</button>
				</div>
			)}
		</NodeViewWrapper>
	);
	function updateDimension(value: string, key: string, max: number) {
		const dimension = Math.min(max, Math.max(10, Math.round(Number(value))));
		if (value && Number.isFinite(dimension))
			updateAttributes({ [key]: dimension });
	}
}

function imageNode(
	name: "fixedImage" | "imageSlot",
	attribute: "assetId" | "fieldId",
) {
	return Node.create({
		name,
		group: "block",
		atom: true,
		addAttributes() {
			return {
				[attribute]: { default: null },
				width: { default: 45 },
				height: { default: 45 },
			};
		},
		addNodeView() {
			return ReactNodeViewRenderer(ImageNodeView);
		},
		renderHTML() {
			return ["div", { "data-agreement-image": name }];
		},
	});
}

const FieldIntegrity = Extension.create({
	name: "fieldIntegrity",
	addProseMirrorPlugins() {
		const fieldMark = this.editor.schema.marks.editField;
		return [
			new Plugin({
				props: {
					transformPasted(slice) {
						function clean(fragment: Fragment): Fragment {
							const nodes: ProseMirrorNode[] = [];
							fragment.forEach((node) => {
								nodes.push(
									node
										.copy(clean(node.content))
										.mark(fieldMark.removeFromSet(node.marks)),
								);
							});
							return Fragment.fromArray(nodes);
						}
						return new Slice(
							clean(slice.content),
							slice.openStart,
							slice.openEnd,
						);
					},
				},
				appendTransaction(transactions, _old, state) {
					if (!transactions.some((transaction) => transaction.docChanged))
						return null;
					const tr = state.tr;
					const used = new Set<string>();
					const completed = new Set<string>();
					state.doc.descendants((block, position) => {
						if (block.type.name === "imageSlot") used.add(block.attrs.fieldId);
						if (!block.isTextblock) return true;
						let previous = "";
						let replacement = "";
						block.forEach((child, offset) => {
							const mark = fieldMark.isInSet(child.marks);
							const start = position + offset + 1;
							if (!child.isText || !mark) {
								if (mark) tr.removeMark(start, start + child.nodeSize, mark);
								previous = "";
								return;
							}
							used.add(mark.attrs.fieldId);
							const id = String(mark.attrs.placementId);
							if (id !== previous) {
								replacement = completed.has(id) ? crypto.randomUUID() : id;
								completed.add(id);
								previous = id;
							}
							if (replacement !== id) {
								tr.removeMark(start, start + child.nodeSize, mark);
								tr.addMark(
									start,
									start + child.nodeSize,
									fieldMark.create({ ...mark.attrs, placementId: replacement }),
								);
							}
						});
						return false;
					});
					const fields = state.doc.attrs.fields as Field[];
					const retained = fields.filter((field) => used.has(field.id));
					if (retained.length !== fields.length)
						tr.setDocAttribute("fields", retained);
					return tr.docChanged ? tr : null;
				},
			}),
		];
	},
});

export const agreementExtensions = [
	StarterKit.configure({
		document: false,
		blockquote: false,
		code: false,
		codeBlock: false,
		horizontalRule: false,
		link: false,
		strike: false,
		heading: { levels: [1, 2, 3] },
	}),
	AgreementRoot,
	TextAlign.configure({ types: ["paragraph", "heading"] }),
	TextStyle,
	AgreementFontSize,
	EditField,
	PageBreak,
	imageNode("fixedImage", "assetId"),
	imageNode("imageSlot", "fieldId"),
	FieldIntegrity,
];
