import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Template } from "@/components/agreements/document";
import { TemplateEditor } from "@/components/agreements/TemplateEditor";
import { saveTemplate } from "@/components/agreements/template-api";

const replace = vi.fn();
vi.mock("@/components/agreements/agreement.module.css", () => ({
	default: {},
}));
vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace, push: vi.fn() }),
}));
vi.mock("@/components/agreements/template-api", () => ({
	saveTemplate: vi.fn(),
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

const saved: Template = {
	id: "t1",
	title: "Rental agreement",
	updatedAt: "2026-12-18T00:00:00Z",
	version: 2,
	schemaVersion: 1,
	assetIds: [],
	document: {
		type: "doc",
		attrs: { fields: [] },
		content: [
			{ type: "paragraph", content: [{ type: "text", text: "Terms" }] },
		],
	},
};

describe("template editor", () => {
	beforeEach(() => {
		vi.mocked(saveTemplate).mockReset();
		replace.mockReset();
	});

	it("asks for a template name and does not call the API without one", async () => {
		const user = userEvent.setup();
		render(<TemplateEditor initialImages={{}} />);
		await user.click(
			await screen.findByRole("button", { name: "Save Template" }),
		);
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Enter a template name.",
		);
		expect(saveTemplate).not.toHaveBeenCalled();
	});

	it("saves a new template and opens its edit page", async () => {
		vi.mocked(saveTemplate).mockResolvedValue(saved);
		const user = userEvent.setup();
		render(<TemplateEditor initialImages={{}} />);
		await user.type(screen.getByLabelText("Template name"), "Rental agreement");
		await user.click(
			await screen.findByRole("button", { name: "Save Template" }),
		);
		expect(await screen.findByText("Template saved.")).toBeInTheDocument();
		expect(saveTemplate).toHaveBeenCalledWith(
			"Rental agreement",
			expect.objectContaining({ type: "doc" }),
			{},
			undefined,
		);
		expect(replace).toHaveBeenCalledWith("/agreements/t1/edit");
	});

	it("shows the server's message when saving fails and keeps the draft", async () => {
		vi.mocked(saveTemplate).mockRejectedValue(
			new Error("This template was changed elsewhere. Reload and try again."),
		);
		const user = userEvent.setup();
		render(<TemplateEditor template={saved} initialImages={{}} />);
		await user.click(
			await screen.findByRole("button", { name: "Save Template" }),
		);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"changed elsewhere",
		);
		expect(screen.queryByText("Template saved.")).not.toBeInTheDocument();
		expect(screen.getByLabelText("Template name")).toHaveValue(
			"Rental agreement",
		);
		expect(replace).not.toHaveBeenCalled();
		expect(saveTemplate).toHaveBeenCalledWith(
			"Rental agreement",
			expect.anything(),
			{},
			saved,
		);
	});

	it("offers Duplicate Template for a saved template only", async () => {
		const { unmount } = render(
			<TemplateEditor template={saved} initialImages={{}} />,
		);
		expect(
			await screen.findByRole("link", {
				name: "Duplicate Template",
				hidden: true,
			}),
		).toHaveAttribute("href", "/agreements/new?duplicate=t1");
		unmount();
		render(<TemplateEditor initialImages={{}} />);
		expect(
			screen.queryByRole("link", { name: "Duplicate Template", hidden: true }),
		).not.toBeInTheDocument();
	});
});
