"use client";

import { Download, ImagePlus, Printer, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
	fieldClass,
	primaryClass,
	secondaryClass,
	WorkspaceShell,
} from "@/components/workspace/WorkspaceShell";
import {
	PAPERS,
	PHOTO_SIZES,
	type SheetOptions,
	sheetLayout,
} from "@/lib/photo-sheet";
import { printDocument } from "@/lib/printDocument";

type Photo = {
	url: string;
	bytes: Uint8Array;
	width: number;
	height: number;
	name: string;
};

export default function PhotoSheetPage() {
	const [photo, setPhoto] = useState<Photo | null>(null);
	const [options, setOptions] = useState<SheetOptions>({
		copies: 8,
		photoSize: "35x45",
		paper: "4x6",
		guides: true,
	});
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [reading, setReading] = useState(false);
	const request = useRef(0);
	const layout = sheetLayout(options);
	useEffect(
		() => () => {
			if (photo) URL.revokeObjectURL(photo.url);
		},
		[photo],
	);
	const mismatch =
		photo &&
		Math.abs(
			photo.width / photo.height - layout.photo.width / layout.photo.height,
		) > 0.03;

	async function select(file?: File) {
		if (!file) return;
		const id = ++request.current;
		setError("");
		setReading(true);
		try {
			if (!["image/jpeg", "image/png"].includes(file.type))
				throw new Error("Choose a JPG or PNG photo.");
			if (file.size > 10 * 1024 * 1024)
				throw new Error("Choose a photo smaller than 10 MB.");
			const url = URL.createObjectURL(file);
			try {
				const image = new window.Image();
				image.src = url;
				await image.decode();
				if (image.naturalWidth * image.naturalHeight > 40_000_000)
					throw new Error("Choose a photo under 40 megapixels.");
				// Normalize camera orientation before embedding the image in the PDF.
				const canvas = document.createElement("canvas");
				const scale = Math.min(
					1,
					4096 / Math.max(image.naturalWidth, image.naturalHeight),
				);
				canvas.width = Math.round(image.naturalWidth * scale);
				canvas.height = Math.round(image.naturalHeight * scale);
				const context = canvas.getContext("2d");
				if (!context)
					throw new Error("Your browser could not prepare the photo.");
				context.fillStyle = "white";
				context.fillRect(0, 0, canvas.width, canvas.height);
				context.drawImage(image, 0, 0, canvas.width, canvas.height);
				const blob = await new Promise<Blob>((resolve, reject) =>
					canvas.toBlob(
						(result) =>
							result
								? resolve(result)
								: reject(new Error("Could not read this photo.")),
						"image/png",
					),
				);
				const bytes = new Uint8Array(await blob.arrayBuffer());
				if (id !== request.current) return;
				setPhoto({
					url: URL.createObjectURL(blob),
					bytes,
					width: canvas.width,
					height: canvas.height,
					name: file.name,
				});
			} finally {
				URL.revokeObjectURL(url);
			}
		} catch (err) {
			if (id === request.current)
				setError(
					err instanceof Error
						? err.message
						: "This photo could not be read. Try another JPG or PNG.",
				);
		} finally {
			if (id === request.current) setReading(false);
		}
	}
	async function generate(print: boolean) {
		if (!photo || busy || reading) return;
		setBusy(true);
		setError("");
		try {
			const { createPhotoSheet } = await import("@/lib/photo-sheet");
			const bytes = await createPhotoSheet(photo.bytes, "png", options);
			const blob = new Blob([new Uint8Array(bytes)], {
				type: "application/pdf",
			});
			if (print) printDocument(blob);
			else {
				const url = URL.createObjectURL(blob);
				const link = document.createElement("a");
				link.href = url;
				link.download = `printar-${options.copies}-photos.pdf`;
				link.click();
				window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
			}
		} catch {
			setError(
				"Could not create the PDF. Try another photo or download again.",
			);
		} finally {
			setBusy(false);
		}
	}
	return (
		<WorkspaceShell>
			<main className="mx-auto max-w-6xl px-5 py-10 sm:px-9">
				<p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#54826e]">
					A photo. A full sheet.
				</p>
				<h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
					Photo sheets
				</h1>
				<p className="mt-3 max-w-xl text-sm leading-6 text-[#58706d]">
					Start with a prepared photo. Choose your copies and paper, then print
					a sheet ready for cutting.
				</p>
				<div className="mt-8 grid gap-7 xl:grid-cols-[340px_minmax(0,1fr)]">
					<section
						aria-label="Photo sheet settings"
						className="space-y-5 rounded-2xl border border-[#dfe8df] bg-white p-6"
					>
						<label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#9bad9e] bg-[#f3f6ee] p-4 text-center focus-within:outline-2 focus-within:outline-[#477c70]">
							<ImagePlus size={25} aria-hidden="true" />
							<span className="text-sm font-semibold">
								{reading
									? "Preparing photo…"
									: photo
										? "Replace photo"
										: "Choose a photo"}
							</span>
							<span className="text-xs text-[#58706d]">
								JPG or PNG · up to 10 MB
							</span>
							<input
								type="file"
								accept="image/jpeg,image/png"
								aria-label="Choose a photo"
								className="sr-only"
								disabled={busy || reading}
								onChange={(e) => {
									void select(e.target.files?.[0]);
									e.target.value = "";
								}}
							/>
						</label>
						{photo && (
							<p className="break-all text-xs text-[#58706d]">{photo.name}</p>
						)}
						<label className="block text-sm font-medium">
							Copies
							<select
								className={fieldClass}
								value={options.copies}
								onChange={(e) =>
									setOptions({
										...options,
										copies: Number(e.target.value) as 8 | 16,
									})
								}
							>
								<option value={8}>8 photos</option>
								<option value={16}>16 photos</option>
							</select>
						</label>
						<label className="block text-sm font-medium">
							Photo dimensions
							<select
								className={fieldClass}
								value={options.photoSize}
								onChange={(e) =>
									setOptions({
										...options,
										photoSize: e.target.value as SheetOptions["photoSize"],
									})
								}
							>
								{Object.entries(PHOTO_SIZES).map(([key, size]) => (
									<option key={key} value={key}>
										{size.label}
									</option>
								))}
							</select>
						</label>
						<label className="block text-sm font-medium">
							Paper size
							<select
								className={fieldClass}
								value={options.paper}
								onChange={(e) =>
									setOptions({
										...options,
										paper: e.target.value as SheetOptions["paper"],
									})
								}
							>
								{Object.entries(PAPERS).map(([key, paper]) => (
									<option key={key} value={key}>
										{paper.label}
									</option>
								))}
							</select>
						</label>
						<label className="flex min-h-11 items-center gap-3 text-sm">
							<input
								type="checkbox"
								checked={options.guides}
								onChange={(e) =>
									setOptions({ ...options, guides: e.target.checked })
								}
								className="size-4 accent-[#173f37]"
							/>
							Cutting guides
						</label>
						<p className="flex items-start gap-2 text-xs leading-5 text-[#58706d]">
							<ShieldCheck size={17} className="shrink-0" />
							Your photo stays in this browser. It is not uploaded or saved on
							our server.
						</p>
					</section>
					<section aria-labelledby="preview-title" className="min-w-0">
						<div className="mb-4 flex flex-wrap items-center justify-between gap-2">
							<h2 id="preview-title" className="font-semibold">
								Sheet preview
							</h2>
							<span className="text-xs text-[#58706d]">
								{options.copies} photos · {layout.sheets.length}{" "}
								{layout.sheets.length === 1 ? "sheet" : "sheets"}
							</span>
						</div>
						<div className="space-y-5 rounded-2xl border border-[#dfe8df] bg-[#eaf0e5] p-5 sm:p-8">
							{layout.sheets.map((positions, index) => (
								<div
									key={positions[0].id}
									role="img"
									aria-label={`Sheet ${index + 1} preview`}
									className="relative mx-auto w-full max-w-lg bg-white shadow-md"
									style={{
										aspectRatio: `${layout.paper.width} / ${layout.paper.height}`,
									}}
								>
									{positions.map((pos) => (
										<div
											key={pos.id}
											className={`absolute flex items-center justify-center bg-[#f3f6ee] ${options.guides ? "outline outline-1 outline-dashed outline-[#9bad9e]" : ""}`}
											style={{
												left: `${(pos.x / layout.paper.width) * 100}%`,
												top: `${(pos.y / layout.paper.height) * 100}%`,
												width: `${(layout.photo.width / layout.paper.width) * 100}%`,
												height: `${(layout.photo.height / layout.paper.height) * 100}%`,
											}}
										>
											{photo ? (
												// Local Blob URLs stay in the browser; Next image optimization is unnecessary.
												// biome-ignore lint/performance/noImgElement: local photo preview
												<img
													src={photo.url}
													alt=""
													className="size-full object-contain"
												/>
											) : (
												<ImagePlus
													className="size-5 text-[#9bad9e]"
													aria-hidden="true"
												/>
											)}
										</div>
									))}
								</div>
							))}
						</div>
						<p className="mt-4 text-sm leading-6 text-[#58706d]">
							<strong>Print at Actual size / 100%.</strong> Select{" "}
							{layout.paper.label} paper{" "}
							{options.paper === "4x6" ? "in landscape" : "in portrait"} and
							turn off “Fit to page”. Check the required photo dimensions before
							printing.
						</p>
						{mismatch && (
							<p
								role="status"
								className="mt-3 rounded-xl bg-[#fff4d9] p-3 text-sm text-[#79541c]"
							>
								This photo has a different shape from the selected dimensions.
								White space will be added to preserve its proportions; it will
								not be cropped or stretched.
							</p>
						)}
						{error && (
							<p role="alert" className="mt-3 text-sm text-red-700">
								{error}
							</p>
						)}
						<div className="mt-5 flex flex-col gap-3 sm:flex-row">
							<button
								type="button"
								className={primaryClass}
								disabled={!photo || busy || reading}
								onClick={() => void generate(false)}
							>
								<Download size={17} />
								{busy ? "Preparing PDF…" : "Download PDF"}
							</button>
							<button
								type="button"
								className={secondaryClass}
								disabled={!photo || busy || reading}
								onClick={() => void generate(true)}
							>
								<Printer size={17} />
								Print sheet
							</button>
						</div>
					</section>
				</div>
			</main>
		</WorkspaceShell>
	);
}
