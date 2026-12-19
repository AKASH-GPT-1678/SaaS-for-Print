import type { JSONContent } from "@tiptap/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Template } from "@/components/agreements/document";
import {
	listTemplates,
	loadTemplate,
	saveTemplate,
} from "@/components/agreements/template-api";
import { api } from "@/lib/api";

vi.mock("@/lib/api", () => ({
	api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

const document: JSONContent = {
	type: "doc",
	content: [
		{ type: "fixedImage", attrs: { assetId: "logo" } },
		{ type: "fixedImage", attrs: { assetId: "stamp" } },
	],
};
const saved: Template = {
	id: "template-1",
	title: "Saved",
	updatedAt: "2026-12-18T00:00:00Z",
	version: 3,
	schemaVersion: 1,
	document,
	assetIds: ["logo"],
};
const png = (name: string) => new Blob([name], { type: "image/png" });

async function metadata(form: FormData) {
	const part = form.get("template") as Blob;
	return JSON.parse(await part.text());
}

describe("agreement template API", () => {
	beforeEach(() => {
		vi.mocked(api.post).mockResolvedValue({ data: saved });
		vi.mocked(api.put).mockResolvedValue({ data: saved });
	});

	it("lists templates", async () => {
		const signal = new AbortController().signal;
		vi.mocked(api.get).mockResolvedValue({ data: [{ id: "a" }] });
		expect(await listTemplates(signal)).toEqual([{ id: "a" }]);
		expect(api.get).toHaveBeenCalledWith("/agreement-templates", { signal });
	});

	it("loads a template together with each of its image assets", async () => {
		const signal = new AbortController().signal;
		const logo = png("logo");
		vi.mocked(api.get).mockImplementation(async (url: string) =>
			url.endsWith("/assets/logo") ? { data: logo } : { data: saved },
		);
		const result = await loadTemplate("template-1", signal);
		expect(result.template).toEqual(saved);
		expect(result.images).toEqual({ logo });
		expect(api.get).toHaveBeenCalledWith(
			"/agreement-templates/template-1/assets/logo",
			{ responseType: "blob", signal },
		);
	});

	it("fails the whole load when one image cannot be fetched", async () => {
		vi.mocked(api.get).mockImplementation(async (url: string) => {
			if (url.includes("/assets/")) throw new Error("Asset missing");
			return { data: saved };
		});
		await expect(
			loadTemplate("template-1", new AbortController().signal),
		).rejects.toThrow("Asset missing");
	});

	it("creates a template with every image and no version", async () => {
		await saveTemplate("New", document, {
			logo: png("logo"),
			stamp: png("stamp"),
		});
		expect(api.put).not.toHaveBeenCalled();
		const [path, form] = vi.mocked(api.post).mock.calls[0] as [
			string,
			FormData,
		];
		expect(path).toBe("/agreement-templates");
		const body = await metadata(form);
		expect(body).toMatchObject({ title: "New", schemaVersion: 1, document });
		expect(body.version).toBeUndefined();
		expect(form.getAll("images")).toHaveLength(2);
	});

	it("updates with the saved version and uploads only new images", async () => {
		await saveTemplate(
			"Renamed",
			document,
			{ logo: png("logo"), stamp: png("stamp") },
			saved,
		);
		const [path, form] = vi.mocked(api.put).mock.calls[0] as [string, FormData];
		expect(path).toBe("/agreement-templates/template-1");
		expect((await metadata(form)).version).toBe(3);
		const uploaded = form.getAll("images") as File[];
		expect(uploaded.map((file) => file.name)).toEqual(["stamp"]);
	});

	it("refuses to save when a new image is missing and sends nothing", async () => {
		await expect(
			saveTemplate("New", document, { logo: png("logo") }),
		).rejects.toThrow("A template image is missing");
		expect(api.post).not.toHaveBeenCalled();
		expect(api.put).not.toHaveBeenCalled();
	});

	it("passes a stale-version rejection to the caller", async () => {
		vi.mocked(api.put).mockRejectedValue(new Error("Template was changed"));
		await expect(
			saveTemplate("Renamed", { type: "doc" }, {}, saved),
		).rejects.toThrow("Template was changed");
	});
});
