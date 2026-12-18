import type { JSONContent } from "@tiptap/core";
import { api } from "@/lib/api";
import { assetIdsFor, type Template, type TemplateSummary } from "./document";

const path = "/agreement-templates";

export async function listTemplates(signal: AbortSignal) {
	return (await api.get<TemplateSummary[]>(path, { signal })).data;
}

export async function loadTemplate(id: string, signal: AbortSignal) {
	const template = (
		await api.get<Template>(`${path}/${encodeURIComponent(id)}`, { signal })
	).data;
	const entries = await Promise.all(
		template.assetIds.map(async (assetId) => {
			const { data } = await api.get<Blob>(
				`${path}/${template.id}/assets/${assetId}`,
				{ responseType: "blob", signal },
			);
			return [assetId, data] as const;
		}),
	);
	return {
		template,
		images: Object.fromEntries(entries) as Record<string, Blob>,
	};
}

export async function saveTemplate(
	title: string,
	document: JSONContent,
	images: Record<string, Blob>,
	saved?: Template,
) {
	const form = new FormData();
	form.append(
		"template",
		new Blob(
			[
				JSON.stringify({
					title,
					document,
					schemaVersion: 1,
					version: saved?.version,
				}),
			],
			{ type: "application/json" },
		),
	);
	for (const id of assetIdsFor(document)) {
		if (saved?.assetIds.includes(id)) continue;
		const image = images[id];
		if (!image)
			throw new Error(
				"A template image is missing. Add it again before saving.",
			);
		form.append("images", image, id);
	}
	const response = saved
		? await api.put<Template>(`${path}/${saved.id}`, form)
		: await api.post<Template>(path, form);
	return response.data;
}
