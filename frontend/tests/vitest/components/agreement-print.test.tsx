import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgreementPrint } from "@/components/agreements/AgreementPrint";
import type { Template } from "@/components/agreements/document";

vi.mock("@/components/agreements/agreement.module.css", () => ({
	default: {},
}));
vi.mock("@/lib/api", () => ({
	getApiErrorMessage: (error: Error, fallback: string) =>
		error.message || fallback,
}));
vi.mock("@/components/workspace/WorkspaceShell", () => ({
	primaryClass: "",
	secondaryClass: "",
	fieldClass: "",
}));
vi.mock("@/components/agreements/AgreementDocument", () => ({
	AgreementDocument: ({
		document,
	}: {
		document: { content?: { content?: { text?: string }[] }[] };
	}) => (
		<p data-testid="rendered">
			{document.content?.[0]?.content?.map((n) => n.text).join("")}
		</p>
	),
}));

const mark = (fieldId: string, placementId: string) => ({
	type: "editField",
	attrs: { fieldId, placementId },
});
const template: Template = {
	id: "t1",
	title: "Service agreement",
	updatedAt: "2026-12-18T00:00:00Z",
	version: 0,
	schemaVersion: 1,
	assetIds: [],
	document: {
		type: "doc",
		attrs: {
			fields: [
				{ id: "name", label: "Customer name", type: "text", required: true },
				{ id: "note", label: "Notes", type: "text", required: false },
				{ id: "photo", label: "Photo", type: "image", required: true },
			],
		},
		content: [
			{
				type: "paragraph",
				content: [
					{ type: "text", text: "Hello " },
					{ type: "text", text: "X", marks: [mark("name", "p1")] },
				],
			},
		],
	},
};
const noPhotoTemplate: Template = {
	...template,
	document: {
		...template.document,
		attrs: {
			fields: template.document.attrs?.fields.filter(
				(field: { type: string }) => field.type === "text",
			),
		},
	},
};

describe("New Print", () => {
	it("lists one input per field in creation order, marking optional ones", () => {
		render(<AgreementPrint template={template} images={{}} />);
		const labels = screen
			.getAllByText(/\((required|optional)\)/)
			.map((el) => el.parentElement?.textContent?.replace(/\s+/g, " ").trim());
		expect(labels).toEqual([
			"Customer name (required)",
			"Notes (optional)",
			"Photo (required)",
		]);
	});

	it("blocks the preview until a required photo is chosen", async () => {
		const user = userEvent.setup();
		render(<AgreementPrint template={template} images={{}} />);
		await user.type(screen.getByLabelText(/Customer name/), "Asha Test");
		await user.click(screen.getByRole("button", { name: "Preview agreement" }));
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Fill in Photo before previewing.",
		);
		expect(screen.queryByText("A4 print preview")).not.toBeInTheDocument();
	});

	it("rejects a photo that is not a JPG or PNG and lets the clerk clear it", async () => {
		const user = userEvent.setup({ applyAccept: false });
		render(<AgreementPrint template={template} images={{}} />);
		await user.upload(
			screen.getByLabelText(/Photo/),
			new File(["x"], "photo.gif", { type: "image/gif" }),
		);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Choose a JPG or PNG image up to 5 MB.",
		);
		expect(
			screen.getByRole("button", { name: "Preview agreement" }),
		).toBeDisabled();
		await user.click(screen.getByRole("button", { name: "Clear photo" }));
		await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
		expect(
			screen.getByRole("button", { name: "Preview agreement" }),
		).toBeEnabled();
	});

	it("previews with the customer's text and skipped optional fields blank", async () => {
		const user = userEvent.setup();
		render(<AgreementPrint template={noPhotoTemplate} images={{}} />);
		await user.type(screen.getByLabelText(/Customer name/), "Asha Test");
		await user.click(screen.getByRole("button", { name: "Preview agreement" }));
		expect(screen.getByText("A4 print preview")).toBeInTheDocument();
		expect(screen.getAllByTestId("rendered")[0]).toHaveTextContent(
			"Hello Asha Test",
		);
	});

	it("clears every entered value when the clerk starts over", async () => {
		const user = userEvent.setup();
		render(<AgreementPrint template={noPhotoTemplate} images={{}} />);
		await user.type(screen.getByLabelText(/Customer name/), "Asha Test");
		await user.type(screen.getByLabelText(/Notes/), "Two copies");
		await user.click(screen.getByRole("button", { name: "Preview agreement" }));
		await user.click(screen.getByRole("button", { name: "Start over" }));
		expect(screen.getByLabelText(/Customer name/)).toHaveValue("");
		expect(screen.getByLabelText(/Notes/)).toHaveValue("");
		expect(screen.queryByText("A4 print preview")).not.toBeInTheDocument();
	});

	it("tells a template without fields that it is ready to print", () => {
		render(
			<AgreementPrint
				template={{
					...template,
					document: { type: "doc", content: [{ type: "paragraph" }] },
				}}
				images={{}}
			/>,
		);
		expect(
			screen.getByText("This template is ready to preview and print."),
		).toBeInTheDocument();
	});
});
