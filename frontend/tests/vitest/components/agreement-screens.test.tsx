import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	AgreementLibrary,
	AgreementPrintScreen,
} from "@/components/agreements/AgreementScreens";
import {
	listTemplates,
	loadTemplate,
} from "@/components/agreements/template-api";

vi.mock("@/components/agreements/agreement.module.css", () => ({
	default: {},
}));
vi.mock("@/components/agreements/template-api", () => ({
	listTemplates: vi.fn(),
	loadTemplate: vi.fn(),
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
vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

describe("agreement library", () => {
	beforeEach(() => {
		vi.mocked(listTemplates).mockReset();
		vi.mocked(loadTemplate).mockReset();
	});

	it("shows the empty state with a way to create the first template", async () => {
		vi.mocked(listTemplates).mockResolvedValue([]);
		render(<AgreementLibrary />);
		expect(
			await screen.findByText("No agreement templates yet"),
		).toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: "Create Template" }),
		).toHaveAttribute("href", "/agreements/new");
		expect(screen.queryByRole("list")).toBeEmptyDOMElement();
	});

	it("lists each template with Edit Template and New Print actions", async () => {
		vi.mocked(listTemplates).mockResolvedValue([
			{
				id: "t1",
				title: "Rental agreement",
				updatedAt: "2026-12-18T00:00:00Z",
			},
			{ id: "t2", title: "Photo consent", updatedAt: "2026-12-17T00:00:00Z" },
		]);
		render(<AgreementLibrary />);
		expect(
			await screen.findByRole("heading", { name: "Rental agreement" }),
		).toBeInTheDocument();
		expect(
			screen.getAllByRole("link", { name: "Edit Template" })[1],
		).toHaveAttribute("href", "/agreements/t2/edit");
		expect(
			screen.getAllByRole("link", { name: "New Print" })[0],
		).toHaveAttribute("href", "/agreements/t1/print");
		expect(
			screen.queryByText("No agreement templates yet"),
		).not.toBeInTheDocument();
	});

	it("shows an error instead of an empty list when loading fails", async () => {
		vi.mocked(listTemplates).mockRejectedValue(new Error("Server is down"));
		render(<AgreementLibrary />);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Server is down",
		);
		expect(
			screen.queryByText("No agreement templates yet"),
		).not.toBeInTheDocument();
		expect(screen.queryByRole("status")).not.toBeInTheDocument();
	});

	it("shows a load error with a way back when a template cannot be opened", async () => {
		vi.mocked(loadTemplate).mockRejectedValue(new Error("Template not found"));
		render(<AgreementPrintScreen id="missing" />);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Template not found",
		);
		expect(
			screen.getByRole("link", { name: "Agreement templates" }),
		).toHaveAttribute("href", "/agreements");
	});
});
