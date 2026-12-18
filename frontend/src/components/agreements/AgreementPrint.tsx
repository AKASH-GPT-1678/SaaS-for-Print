"use client";

import Link from "next/link";
import {
	type FormEvent,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import {
	fieldClass,
	primaryClass,
	secondaryClass,
} from "@/components/workspace/WorkspaceShell";
import { getApiErrorMessage } from "@/lib/api";
import { AgreementDocument } from "./AgreementDocument";
import styles from "./agreement.module.css";
import {
	fieldsFor,
	fillDocument,
	type Template,
	validateImage,
} from "./document";
import { useObjectUrls } from "./use-object-urls";

export function AgreementPrint({
	template,
	images,
}: {
	template: Template;
	images: Record<string, Blob>;
}) {
	const fields = fieldsFor(template.document);
	const [values, setValues] = useState<Record<string, string>>({});
	const [photos, setPhotos] = useState<Record<string, File>>({});
	const [photoErrors, setPhotoErrors] = useState<Record<string, string>>({});
	const [pending, setPending] = useState<Record<string, boolean>>({});
	const [preview, setPreview] = useState(false);
	const [printing, setPrinting] = useState(false);
	const [error, setError] = useState("");
	const [session, setSession] = useState(0);
	const currentSelection = useRef<Record<string, File | undefined>>({});
	const printRoot = useRef<HTMLDivElement>(null);
	const assets = useObjectUrls(images);
	const photoUrls = useObjectUrls(photos);
	const filled = fillDocument(template.document, values);

	const reset = useCallback(() => {
		currentSelection.current = {};
		setValues({});
		setPhotos({});
		setPhotoErrors({});
		setPending({});
		setPreview(false);
		setError("");
		setSession((current) => current + 1);
	}, []);
	useEffect(() => {
		function discardRestoredSession(event: PageTransitionEvent) {
			if (event.persisted) reset();
		}
		window.addEventListener("pageshow", discardRestoredSession);
		return () => window.removeEventListener("pageshow", discardRestoredSession);
	}, [reset]);

	async function selectPhoto(id: string, file?: File) {
		currentSelection.current[id] = file;
		setPhotoErrors((current) => ({ ...current, [id]: "" }));
		setPhotos(({ [id]: _removed, ...remaining }) => remaining);
		setPending((current) => ({ ...current, [id]: !!file }));
		if (!file) return;
		try {
			await validateImage(file);
			if (currentSelection.current[id] === file)
				setPhotos((current) => ({ ...current, [id]: file }));
		} catch (failure) {
			if (currentSelection.current[id] === file)
				setPhotoErrors((current) => ({
					...current,
					[id]: getApiErrorMessage(failure, "This photo could not be opened."),
				}));
		} finally {
			if (currentSelection.current[id] === file)
				setPending((current) => ({ ...current, [id]: false }));
		}
	}

	function showPreview(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const missing = fields.find(
			(field) =>
				field.required &&
				(field.type === "text" ? !values[field.id]?.trim() : !photos[field.id]),
		);
		if (missing) {
			setError(`Fill in ${missing.label} before previewing.`);
			document.getElementById(`agreement-field-${missing.id}`)?.focus();
			return;
		}
		setError("");
		setPreview(true);
	}

	async function print() {
		const root = printRoot.current;
		if (!root || printing) return;
		setPrinting(true);
		setError("");
		try {
			await Promise.all([
				document.fonts.ready,
				...Array.from(root.querySelectorAll("img"), (image) => image.decode()),
			]);
			if (printRoot.current === root) window.print();
		} catch {
			setError(
				"An image could not load for printing. Check the preview and try again.",
			);
		} finally {
			setPrinting(false);
		}
	}

	return (
		<main className="mx-auto max-w-6xl px-4 py-7 sm:px-8">
			<Link
				href="/agreements"
				className="text-sm font-medium underline underline-offset-4"
			>
				Agreement templates
			</Link>
			<header className="mt-4 flex flex-wrap items-center justify-between gap-4">
				<div>
					<p className="text-sm font-medium text-[#456d5a]">
						{preview ? "A4 print preview" : "New Print"}
					</p>
					<h1 className="mt-1 text-3xl font-semibold tracking-tight">
						{template.title}
					</h1>
				</div>
				<button type="button" onClick={reset} className={secondaryClass}>
					Start over
				</button>
			</header>
			{error && (
				<p role="alert" className="mt-4 text-sm text-red-800">
					{error}
				</p>
			)}
			{!preview ? (
				<form
					key={session}
					className="mt-6 max-w-xl rounded-xl border border-[#dfe8df] bg-white p-5 sm:p-6"
					onSubmit={showPreview}
				>
					<h2 className="text-lg font-semibold">Print details</h2>
					{fields.length === 0 && (
						<p className="mt-3 text-sm text-[#58706d]">
							This template is ready to preview and print.
						</p>
					)}
					{fields.map((field) => {
						const id = `agreement-field-${field.id}`;
						return (
							<div key={field.id} className="mt-4">
								<label htmlFor={id} className="block text-sm font-medium">
									{field.label}{" "}
									<span className="font-normal text-[#58706d]">
										({field.required ? "required" : "optional"})
									</span>
								</label>
								{field.type === "text" ? (
									<textarea
										id={id}
										className={fieldClass}
										rows={2}
										maxLength={4000}
										required={field.required}
										value={values[field.id] ?? ""}
										onChange={(event) =>
											setValues((current) => ({
												...current,
												[field.id]: event.target.value,
											}))
										}
									/>
								) : (
									<>
										<input
											id={id}
											type="file"
											accept="image/png,image/jpeg"
											className={`${fieldClass} py-2`}
											onChange={(event) => {
												const file = event.target.files?.[0];
												event.target.value = "";
												void selectPhoto(field.id, file);
											}}
										/>
										{photos[field.id] && (
											<div className="mt-2 flex flex-wrap gap-3 text-sm">
												<span className="break-all">
													{photos[field.id].name}
												</span>
												<button
													className="underline"
													type="button"
													onClick={() => void selectPhoto(field.id)}
												>
													Remove photo
												</button>
											</div>
										)}
										{photoErrors[field.id] && (
											<p role="alert" className="mt-2 text-sm text-red-800">
												{photoErrors[field.id]}{" "}
												<button
													type="button"
													className="underline"
													onClick={() => void selectPhoto(field.id)}
												>
													Clear photo
												</button>
											</p>
										)}
									</>
								)}
							</div>
						);
					})}
					<button
						type="submit"
						className={`${primaryClass} mt-5`}
						disabled={
							Object.values(pending).some(Boolean) ||
							Object.values(photoErrors).some(Boolean)
						}
					>
						Preview agreement
					</button>
				</form>
			) : (
				<div className="mt-6">
					<div className="flex flex-wrap gap-2">
						<button
							type="button"
							className={secondaryClass}
							onClick={() => setPreview(false)}
						>
							Edit print details
						</button>
						<button
							type="button"
							className={primaryClass}
							disabled={
								printing ||
								[...Object.keys(images), ...Object.keys(photos)].length >
									Object.keys(assets).length + Object.keys(photoUrls).length
							}
							onClick={print}
						>
							{printing ? "Preparing…" : "Print"}
						</button>
					</div>
					<div className={`${styles.sheet} mx-auto mt-5 bg-white shadow-sm`}>
						<AgreementDocument
							document={filled}
							assets={assets}
							photos={photoUrls}
						/>
					</div>
					{createPortal(
						<div
							ref={printRoot}
							data-agreement-print
							className={styles.printRoot}
						>
							<AgreementDocument
								document={filled}
								assets={assets}
								photos={photoUrls}
							/>
						</div>,
						document.body,
					)}
				</div>
			)}
		</main>
	);
}
