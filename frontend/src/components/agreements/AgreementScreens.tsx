"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import {
	primaryClass,
	secondaryClass,
} from "@/components/workspace/WorkspaceShell";
import { getApiErrorMessage } from "@/lib/api";
import { AgreementPrint } from "./AgreementPrint";
import type { Template, TemplateSummary } from "./document";
import { TemplateEditor } from "./TemplateEditor";
import { listTemplates, loadTemplate } from "./template-api";

const noImages: Record<string, Blob> = {};

export function AgreementLibrary() {
	const [templates, setTemplates] = useState<TemplateSummary[]>();
	const [error, setError] = useState("");
	useEffect(() => {
		const controller = new AbortController();
		listTemplates(controller.signal)
			.then(setTemplates)
			.catch((failure) => {
				if (!controller.signal.aborted)
					setError(getApiErrorMessage(failure, "Could not load templates."));
			});
		return () => controller.abort();
	}, []);
	return (
		<main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
			<header className="flex flex-wrap items-center justify-between gap-4">
				<h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
					Agreement templates
				</h1>
				<Link href="/agreements/new" className={primaryClass}>
					Create Template
				</Link>
			</header>
			{error && (
				<p className="mt-6 text-sm text-red-800" role="alert">
					{error}
				</p>
			)}
			{!templates && !error && (
				<p className="mt-6 text-sm" role="status">
					Loading templates…
				</p>
			)}
			{templates?.length === 0 && (
				<div className="mt-6 rounded-xl border border-dashed border-[#a8bcae] bg-white p-8">
					<h2 className="font-semibold">No agreement templates yet</h2>
					<p className="mt-2 text-sm text-[#58706d]">
						Create your first template to reuse it for future prints.
					</p>
				</div>
			)}
			<ul className="mt-6 grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
				{templates?.map((template) => (
					<li
						key={template.id}
						className="flex flex-col rounded-xl border border-[#dfe8df] bg-white p-5"
					>
						<h2 className="break-words text-lg font-semibold">
							{template.title}
						</h2>
						<p className="mt-1 text-sm text-[#58706d]">
							Edited{" "}
							{new Intl.DateTimeFormat(undefined, {
								dateStyle: "medium",
							}).format(new Date(template.updatedAt))}
						</p>
						<div className="mt-auto flex flex-wrap gap-2 pt-6">
							<Link
								className={secondaryClass}
								href={`/agreements/${template.id}/edit`}
							>
								Edit Template
							</Link>
							<Link
								className={primaryClass}
								href={`/agreements/${template.id}/print`}
							>
								New Print
							</Link>
						</div>
					</li>
				))}
			</ul>
		</main>
	);
}

function LoadAgreement({
	id,
	children,
}: {
	id: string;
	children: (template: Template, images: Record<string, Blob>) => ReactNode;
}) {
	const [result, setResult] =
		useState<Awaited<ReturnType<typeof loadTemplate>>>();
	const [error, setError] = useState("");
	useEffect(() => {
		const controller = new AbortController();
		loadTemplate(id, controller.signal)
			.then(setResult)
			.catch((failure) => {
				if (!controller.signal.aborted)
					setError(
						getApiErrorMessage(failure, "Could not load this template."),
					);
			});
		return () => controller.abort();
	}, [id]);
	if (result) return children(result.template, result.images);
	return (
		<main className="p-7">
			<Link href="/agreements" className="text-sm underline">
				Agreement templates
			</Link>
			{error ? (
				<p className="mt-4 text-sm text-red-800" role="alert">
					{error}
				</p>
			) : (
				<p className="mt-4 text-sm" role="status">
					Loading template…
				</p>
			)}
		</main>
	);
}

export function AgreementEditorScreen({
	id,
	duplicate,
}: {
	id?: string;
	duplicate?: boolean;
}) {
	if (!id) return <TemplateEditor initialImages={noImages} />;
	return (
		<LoadAgreement id={id} key={id}>
			{(template, images) => (
				<TemplateEditor
					template={template}
					initialImages={images}
					duplicate={duplicate}
				/>
			)}
		</LoadAgreement>
	);
}

export function AgreementPrintScreen({ id }: { id: string }) {
	return (
		<LoadAgreement id={id} key={id}>
			{(template, images) => (
				<AgreementPrint template={template} images={images} />
			)}
		</LoadAgreement>
	);
}
