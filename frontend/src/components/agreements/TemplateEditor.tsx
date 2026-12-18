"use client";

import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import {
	fieldClass,
	primaryClass,
	secondaryClass,
} from "@/components/workspace/WorkspaceShell";
import { getApiErrorMessage } from "@/lib/api";
import { AgreementDocument } from "./AgreementDocument";
import styles from "./agreement.module.css";
import {
	blankDocument,
	type Field,
	type Template,
	validateImage,
} from "./document";
import {
	AgreementImages,
	agreementExtensions,
	fontSizes,
} from "./editor-extensions";
import { saveTemplate } from "./template-api";
import { useObjectUrls } from "./use-object-urls";

const toolbarButton =
	"rounded px-2.5 py-2 text-sm hover:bg-[#edf4ee] aria-pressed:bg-[#dcebe0] focus-visible:outline-2 focus-visible:outline-[#477c70]";
const noFields: Field[] = [];

type MarkRequest = { type: Field["type"]; from: number; to: number };

export function TemplateEditor({
	template,
	initialImages,
	duplicate = false,
}: {
	template?: Template;
	initialImages: Record<string, Blob>;
	duplicate?: boolean;
}) {
	const router = useRouter();
	const [saved, setSaved] = useState(duplicate ? undefined : template);
	const [title, setTitle] = useState(
		duplicate && template
			? `Copy of ${template.title}`.slice(0, 120)
			: (template?.title ?? ""),
	);
	const [images, setImages] = useState(initialImages);
	const urls = useObjectUrls(images);
	const [markMode, setMarkMode] = useState(false);
	const [markRequest, setMarkRequest] = useState<MarkRequest>();
	const [preview, setPreview] = useState(false);
	const [saving, setSaving] = useState(false);
	const [loadingImage, setLoadingImage] = useState(false);
	const [error, setError] = useState("");
	const [message, setMessage] = useState("");
	const titleInput = useRef<HTMLInputElement>(null);
	const imageInput = useRef<HTMLInputElement>(null);
	const editor = useEditor({
		extensions: agreementExtensions,
		content: template?.document ?? blankDocument,
		immediatelyRender: false,
		editorProps: {
			attributes: {
				"aria-label": "Agreement document",
				role: "textbox",
				"aria-multiline": "true",
			},
		},
	});
	const toolbar = useEditorState({
		editor,
		selector: ({ editor: current }) =>
			current && {
				fields: current.state.doc.attrs.fields as Field[],
				bold: current.isActive("bold"),
				italic: current.isActive("italic"),
				underline: current.isActive("underline"),
				ordered: current.isActive("orderedList"),
				bullet: current.isActive("bulletList"),
				level: current.getAttributes("heading").level ?? 0,
				fontSize: current.getAttributes("textStyle").fontSize ?? "",
				alignment:
					current.getAttributes("paragraph").textAlign ??
					current.getAttributes("heading").textAlign ??
					"left",
			},
	});
	const fields =
		(editor?.state.doc.attrs.fields as Field[] | undefined) ?? noFields;

	function setField(field: Field) {
		if (!editor) return;
		const next = fields.map((existing) =>
			existing.id === field.id ? field : existing,
		);
		editor.view.dispatch(editor.state.tr.setDocAttribute("fields", next));
	}

	function removeField(fieldId: string) {
		if (!editor) return;
		const tr = editor.state.tr;
		const markType = editor.schema.marks.editField;
		editor.state.doc.descendants((node, pos) => {
			const start = tr.mapping.map(pos);
			if (node.type.name === "imageSlot" && node.attrs.fieldId === fieldId)
				tr.delete(start, start + node.nodeSize);
			const mark = markType.isInSet(node.marks);
			if (mark?.attrs.fieldId === fieldId)
				tr.removeMark(start, start + node.nodeSize, mark);
		});
		tr.setDocAttribute(
			"fields",
			fields.filter((field) => field.id !== fieldId),
		);
		editor.view.dispatch(tr);
	}

	function startMark(type: Field["type"]) {
		if (!editor) return;
		setError("");
		let { from, to } = editor.state.selection;
		if (type === "text") {
			const blocks: { from: number; to: number }[] = [];
			editor.state.doc.nodesBetween(from, to, (node, position) => {
				if (!node.isTextblock) return true;
				blocks.push({ from: position + 1, to: position + node.nodeSize - 1 });
				return false;
			});
			if (blocks.length !== 1) {
				setError("Select text within one paragraph or list item.");
				return;
			}
			from = Math.max(from, blocks[0].from);
			to = Math.min(to, blocks[0].to);
			if (from >= to || !editor.state.doc.textBetween(from, to).trim()) {
				setError("Select text within one paragraph or list item.");
				return;
			}
			let invalid = false;
			editor.state.doc.nodesBetween(from, to, (node) => {
				if (
					node.type.name === "hardBreak" ||
					node.marks.some((mark) => mark.type.name === "editField")
				)
					invalid = true;
			});
			if (invalid) {
				setError("Choose text without an existing Edit Mark or a line break.");
				return;
			}
		}
		setMarkRequest({ type, from, to });
	}

	function applyField(request: MarkRequest, field: Field, existing: boolean) {
		if (!editor) return;
		const chain = editor.chain().focus();
		if (!existing)
			chain.command(({ tr }) => {
				tr.setDocAttribute("fields", [...fields, field]);
				return true;
			});
		if (request.type === "image")
			chain.insertContentAt(request.to, {
				type: "imageSlot",
				attrs: { fieldId: field.id },
			});
		else
			chain.command(({ tr }) => {
				tr.addMark(
					request.from,
					request.to,
					editor.schema.marks.editField.create({
						fieldId: field.id,
						placementId: crypto.randomUUID(),
					}),
				);
				return true;
			});
		chain.run();
		setMarkRequest(undefined);
	}

	async function insertImage(file?: File) {
		if (!file || !editor) return;
		setLoadingImage(true);
		try {
			await validateImage(file);
			if (editor.isDestroyed) return;
			const id = crypto.randomUUID();
			setImages((current) => ({ ...current, [id]: file }));
			editor
				.chain()
				.focus()
				.insertContentAt(editor.state.selection.to, {
					type: "fixedImage",
					attrs: { assetId: id },
				})
				.run();
			setError("");
		} catch (failure) {
			setError(getApiErrorMessage(failure, "This image could not be opened."));
		} finally {
			setLoadingImage(false);
		}
	}

	async function save() {
		if (!editor || saving || loadingImage) return;
		if (!title.trim()) {
			setError("Enter a template name.");
			titleInput.current?.focus();
			return;
		}
		setSaving(true);
		setError("");
		setMessage("");
		try {
			const result = await saveTemplate(title, editor.getJSON(), images, saved);
			setSaved(result);
			setMessage("Template saved.");
			if (!saved) router.replace(`/agreements/${result.id}/edit`);
		} catch (failure) {
			setError(getApiErrorMessage(failure, "The template could not be saved."));
		} finally {
			setSaving(false);
		}
	}

	return (
		<main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-9">
			<Link
				href="/agreements"
				className="text-sm font-medium underline underline-offset-4"
			>
				Agreement templates
			</Link>
			<header className="mt-4 flex flex-wrap items-center justify-between gap-4">
				<h1 className="text-3xl font-semibold tracking-tight">
					{saved
						? "Edit template"
						: duplicate
							? "Duplicate template"
							: "Create template"}
				</h1>
				<div className="flex flex-wrap gap-2">
					{saved && (
						<details className="relative">
							<summary className={`${secondaryClass} cursor-pointer`}>
								Template menu
							</summary>
							<Link
								href={`/agreements/new?duplicate=${saved.id}`}
								className="absolute right-0 z-10 mt-2 w-max rounded-lg border border-[#dfe8df] bg-white p-3 text-sm shadow"
							>
								Duplicate Template
							</Link>
						</details>
					)}
					<button
						type="button"
						className={secondaryClass}
						disabled={!editor}
						onClick={() => setPreview(!preview)}
					>
						{preview ? "Back to editor" : "Print Preview"}
					</button>
					<button
						type="button"
						className={primaryClass}
						disabled={!editor || saving || loadingImage}
						onClick={save}
					>
						{saving ? "Saving…" : "Save Template"}
					</button>
				</div>
			</header>
			<label className="mt-5 block max-w-lg text-sm font-medium">
				Template name
				<input
					ref={titleInput}
					disabled={saving}
					className={fieldClass}
					value={title}
					onChange={(event) => setTitle(event.target.value)}
					maxLength={120}
					placeholder="Name this template"
				/>
			</label>
			{error && (
				<p role="alert" className="mt-3 text-sm text-red-800">
					{error}
				</p>
			)}
			<p role="status" className="mt-2 text-sm text-[#315e4d]">
				{message}
			</p>
			{editor && (
				<div
					inert={saving}
					className="mt-5 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_16rem]"
				>
					<div className="min-w-0 overflow-hidden rounded-xl border border-[#dfe8df] bg-[#edf0eb]">
						{!preview && (
							<fieldset
								aria-label="Document formatting"
								className="flex flex-wrap items-center gap-1 border-b border-[#dfe8df] bg-white p-2"
							>
								<select
									aria-label="Paragraph style"
									className={toolbarButton}
									value={toolbar?.level ?? 0}
									onChange={(event) => {
										const level = Number(event.target.value) as 0 | 1 | 2 | 3;
										if (level)
											editor.chain().focus().setHeading({ level }).run();
										else editor.chain().focus().setParagraph().run();
									}}
								>
									<option value={0}>Paragraph</option>
									<option value={1}>Heading 1</option>
									<option value={2}>Heading 2</option>
									<option value={3}>Heading 3</option>
								</select>
								<select
									aria-label="Font size"
									className={toolbarButton}
									value={toolbar?.fontSize ?? ""}
									onChange={(event) => {
										const value = event.target.value;
										if (value) editor.chain().focus().setFontSize(value).run();
										else editor.chain().focus().unsetFontSize().run();
									}}
								>
									<option value="">Default size</option>
									{fontSizes.map((size) => (
										<option key={size} value={`${size}pt`}>
											{size} pt
										</option>
									))}
								</select>
								<button
									type="button"
									className={`${toolbarButton} font-bold`}
									aria-label="Bold"
									aria-pressed={toolbar?.bold}
									onClick={() => editor.chain().focus().toggleBold().run()}
								>
									B
								</button>
								<button
									type="button"
									className={`${toolbarButton} italic`}
									aria-label="Italic"
									aria-pressed={toolbar?.italic}
									onClick={() => editor.chain().focus().toggleItalic().run()}
								>
									I
								</button>
								<button
									type="button"
									className={`${toolbarButton} underline`}
									aria-label="Underline"
									aria-pressed={toolbar?.underline}
									onClick={() => editor.chain().focus().toggleUnderline().run()}
								>
									U
								</button>
								<select
									aria-label="Text alignment"
									className={toolbarButton}
									value={toolbar?.alignment ?? "left"}
									onChange={(event) =>
										editor
											.chain()
											.focus()
											.setTextAlign(event.target.value)
											.run()
									}
								>
									<option value="left">Align left</option>
									<option value="center">Center</option>
									<option value="right">Align right</option>
									<option value="justify">Justify</option>
								</select>
								<button
									type="button"
									className={toolbarButton}
									aria-pressed={toolbar?.ordered}
									onClick={() =>
										editor.chain().focus().toggleOrderedList().run()
									}
								>
									Numbered list
								</button>
								<button
									type="button"
									className={toolbarButton}
									aria-pressed={toolbar?.bullet}
									onClick={() =>
										editor.chain().focus().toggleBulletList().run()
									}
								>
									Bullets
								</button>
								<button
									type="button"
									className={toolbarButton}
									onClick={() => editor.chain().focus().undo().run()}
								>
									Undo
								</button>
								<button
									type="button"
									className={toolbarButton}
									onClick={() => editor.chain().focus().redo().run()}
								>
									Redo
								</button>
								<input
									ref={imageInput}
									type="file"
									accept="image/png,image/jpeg"
									hidden
									onChange={(event) => {
										const file = event.target.files?.[0];
										event.target.value = "";
										void insertImage(file);
									}}
								/>
								<button
									type="button"
									className={toolbarButton}
									disabled={loadingImage}
									onClick={() => imageInput.current?.click()}
								>
									Insert Image
								</button>
								<button
									type="button"
									className={toolbarButton}
									onClick={() =>
										editor
											.chain()
											.focus()
											.insertContentAt(editor.state.selection.to, {
												type: "pageBreak",
											})
											.run()
									}
								>
									Insert Page Break
								</button>
								<button
									type="button"
									className={toolbarButton}
									aria-pressed={markMode}
									onClick={() => setMarkMode(!markMode)}
								>
									Mark Mode
								</button>
							</fieldset>
						)}
						{markMode && !preview && (
							<div className="flex flex-wrap items-center gap-2 border-b border-[#dfe8df] bg-[#e4efe6] px-3 py-2 text-sm">
								<span className="mr-auto">
									Select text or place an image field.
								</span>
								<button
									type="button"
									className={toolbarButton}
									onClick={() => startMark("text")}
								>
									Mark selected text
								</button>
								<button
									type="button"
									className={toolbarButton}
									onClick={() => startMark("image")}
								>
									Add image field
								</button>
							</div>
						)}
						<div
							className={`${styles.sheet} mx-auto my-3 bg-white shadow-sm sm:my-5`}
						>
							<div hidden={preview} className={styles.document}>
								<AgreementImages.Provider value={{ urls, fields }}>
									<EditorContent editor={editor} />
								</AgreementImages.Provider>
							</div>
							{preview && (
								<AgreementDocument document={editor.getJSON()} assets={urls} />
							)}
						</div>
					</div>
					<aside className="rounded-xl border border-[#dfe8df] bg-white p-4">
						<h2 className="font-semibold">Template fields</h2>
						{fields.length === 0 && (
							<p className="mt-2 text-sm text-[#58706d]">
								Use Mark Mode to add a field.
							</p>
						)}
						{fields.map((field) => (
							<div
								key={field.id}
								className="mt-3 space-y-2 border-t border-[#edf0eb] pt-3 text-sm"
							>
								<label className="block font-medium">
									{field.type === "image" ? "Image field" : "Text field"}
									<input
										key={field.label}
										className="mt-1 w-full rounded border border-[#d9e2d6] p-2"
										defaultValue={field.label}
										maxLength={80}
										onBlur={(event) => {
											const label = event.target.value.trim();
											if (label) setField({ ...field, label });
											else event.target.value = field.label;
										}}
									/>
								</label>
								<div className="flex items-center justify-between gap-2">
									<label className="inline-flex items-center gap-2">
										<input
											type="checkbox"
											checked={field.required}
											onChange={(event) =>
												setField({ ...field, required: event.target.checked })
											}
										/>{" "}
										Required
									</label>
									<button
										type="button"
										className="underline"
										aria-label={`Remove field ${field.label}`}
										onClick={() => removeField(field.id)}
									>
										Remove
									</button>
								</div>
							</div>
						))}
					</aside>
				</div>
			)}
			{markRequest && (
				<FieldDialog
					request={markRequest}
					fields={fields}
					close={() => setMarkRequest(undefined)}
					apply={applyField}
				/>
			)}
		</main>
	);
}

function FieldDialog({
	request,
	fields,
	close,
	apply,
}: {
	request: MarkRequest;
	fields: Field[];
	close: () => void;
	apply: (request: MarkRequest, field: Field, existing: boolean) => void;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [existing, setExisting] = useState("");
	const [label, setLabel] = useState("");
	const matchingFields = fields.filter((field) => field.type === request.type);
	useEffect(() => {
		dialog.current?.showModal();
	}, []);
	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const linked = matchingFields.find((field) => field.id === existing);
		if (linked) apply(request, linked, true);
		else if (label.trim())
			apply(
				request,
				{
					id: crypto.randomUUID(),
					label: label.trim(),
					type: request.type,
					required: true,
				},
				false,
			);
	}
	return (
		<dialog
			ref={dialog}
			onClose={close}
			aria-labelledby="field-dialog-title"
			className="m-auto w-[min(92vw,26rem)] rounded-xl border border-[#dfe8df] bg-white p-5 text-[#173138] shadow-xl backdrop:bg-black/35"
		>
			<form onSubmit={submit}>
				<h2 id="field-dialog-title" className="text-lg font-semibold">
					{request.type === "image" ? "Add image field" : "Mark selected text"}
				</h2>
				{matchingFields.length > 0 && (
					<label className="mt-4 block text-sm font-medium">
						Field to use
						<select
							className={fieldClass}
							value={existing}
							onChange={(event) => setExisting(event.target.value)}
						>
							<option value="">Create a new field</option>
							{matchingFields.map((field) => (
								<option key={field.id} value={field.id}>
									{field.label}
								</option>
							))}
						</select>
					</label>
				)}
				{!existing && (
					<label className="mt-4 block text-sm font-medium">
						Field name
						<input
							className={fieldClass}
							maxLength={80}
							required
							value={label}
							onChange={(event) => setLabel(event.target.value)}
						/>
					</label>
				)}
				<div className="mt-5 flex justify-end gap-2">
					<button
						type="button"
						className={secondaryClass}
						onClick={() => dialog.current?.close()}
					>
						Cancel
					</button>
					<button
						className={primaryClass}
						disabled={!existing && !label.trim()}
						type="submit"
					>
						Add mark
					</button>
				</div>
			</form>
		</dialog>
	);
}
