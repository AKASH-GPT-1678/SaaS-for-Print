import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import PhotoSheetPage from "@/app/photo-sheet/page";

vi.mock("@/components/workspace/WorkspaceShell", () => ({
	WorkspaceShell: ({ children }: { children: ReactNode }) => children,
	fieldClass: "",
	primaryClass: "",
	secondaryClass: "",
}));

describe("photo sheet controls", () => {
	it("requires a photo before download or print and explains print scaling", () => {
		render(<PhotoSheetPage />);
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Print sheet" })).toBeDisabled();
		expect(
			screen.getByText("Print at Actual size / 100%."),
		).toBeInTheDocument();
	});
	it("previews extra sheets rather than shrinking sixteen photos", async () => {
		const user = userEvent.setup();
		render(<PhotoSheetPage />);
		await user.selectOptions(
			screen.getByRole("combobox", { name: "Copies" }),
			"16",
		);
		expect(screen.getByText("16 photos · 2 sheets")).toBeInTheDocument();
		expect(
			screen.getByRole("img", { name: "Sheet 2 preview" }),
		).toBeInTheDocument();
		await user.selectOptions(
			screen.getByRole("combobox", { name: "Paper size" }),
			"a4",
		);
		expect(screen.getByText("16 photos · 1 sheet")).toBeInTheDocument();
	});
	it("rejects unsupported photo formats with a useful error", async () => {
		const user = userEvent.setup({ applyAccept: false });
		render(<PhotoSheetPage />);
		await user.upload(
			screen.getByLabelText("Choose a photo"),
			new File(["gif"], "photo.gif", { type: "image/gif" }),
		);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Choose a JPG or PNG",
		);
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
	});
});
